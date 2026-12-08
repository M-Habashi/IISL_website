#!/usr/bin/env node
// Makes small WebP copies of the photos the site uses.
//
//   cd tools/optimize-images
//   npm ci            (first time only; installs the "sharp" image library)
//   node optimize.mjs
//
// Reads the photo paths from data/*.json, writes the copies to assets/opt/ and records them in
// data/image-manifest.json. The site build (site/build.mjs) uses a copy when the manifest has one
// and falls back to the original photo when it does not, so running this tool is optional but
// makes pages far lighter. Run it again after adding or replacing a photo; unchanged photos are skipped.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT_DIR = 'assets/opt';
const MANIFEST = join(ROOT, 'data', 'image-manifest.json');

// Widths (CSS pixels x2 for sharp screens) each kind of photo is shown at.
const ROLES = {
  hero: { widths: [640, 960, 1440], quality: 68 },   // the hero frame is at most 720 px wide
  poster: { widths: [640, 1100], quality: 80 },
  news: { widths: [480, 960, 1600], quality: 70 },
  facility: { widths: [480, 960], quality: 72 },
  person: { widths: [240, 480], quality: 74 },
  former: { widths: [160, 320], quality: 72 },
  logo: { widths: [240, 480], quality: 92, cutBlack: true }, // the logo file has a black background: make it transparent
};

const json = (p) => JSON.parse(readFileSync(join(ROOT, 'data', p), 'utf8'));

function collect() {
  const wanted = new Map(); // src -> { role, trim, raw, sides } (first role wins; hero before others)
  // raw: ignore the camera's orientation tag (for photos whose tag is wrong and turns them sideways)
  // sides: cut this fraction off the left and the right edge (for photos with lines along their edges)
  const add = (src, role, trim = 0, raw = false, sides = 0) => { if (src && !wanted.has(src)) wanted.set(src, { role, trim, raw, sides }); };
  const home = json('home.json');
  for (const p of home.photos ?? []) add(p.src, 'hero', p.trimBottom ?? 0); // trimBottom: cut a caption strip off the bottom
  add('logo.png', 'logo');
  const people = json('people.json');
  for (const g of people.current ?? []) for (const p of g.people) add(p.photo, 'person');
  for (const g of people.former ?? []) for (const p of g.people) add(p.photo, 'former');
  for (const n of json('news.json')) for (const i of n.images ?? []) add(i.src, 'news');
  // photos whose camera orientation tag is wrong (facilities.json ignoreOrientation), wherever they are used
  const rawOnes = new Set(json('facilities.json').flatMap((g) => g.items.filter((i) => i.ignoreOrientation).map((i) => i.image)));
  for (const g of json('facilities.json')) {
    if (g.tile) add(g.tile, 'facility', 0, rawOnes.has(g.tile));
    for (const i of g.items) { add(i.image, 'facility', 0, Boolean(i.ignoreOrientation), i.trimSides ?? 0); add(i.poster, 'poster'); }
  }
  return wanted;
}

const slug = (s) => s.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);

// Light artwork on a black ground -> the same artwork on a transparent ground.
async function blackToTransparent(image) {
  const { data: px, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < px.length; i += 4) {
    const a = Math.max(px[i], px[i + 1], px[i + 2]);
    if (a === 0) { px[i + 3] = 0; continue; }
    px[i] = Math.round((px[i] * 255) / a); px[i + 1] = Math.round((px[i + 1] * 255) / a); px[i + 2] = Math.round((px[i + 2] * 255) / a);
    px[i + 3] = Math.round((a * px[i + 3]) / 255);
  }
  return sharp(px, { raw: { width: info.width, height: info.height, channels: 4 } });
}

// A preview for while the photo loads: the photo at 20 px wide (about half a kilobyte, kept in the
// manifest as a data URL) and its average colour. The site draws it large, which softens it.
async function preview(file) {
  const small = await sharp(file).resize({ width: 20 }).webp({ quality: 45 }).toBuffer();
  const { data } = await sharp(file).resize(1, 1, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { ph: `data:image/webp;base64,${small.toString('base64')}`, color: '#' + [...data.subarray(0, 3)].map((v) => v.toString(16).padStart(2, '0')).join('') };
}

async function run() {
  const wanted = collect();
  const old = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};
  const manifest = {};
  const keep = new Set();
  let made = 0, skipped = 0, missing = 0, bytesIn = 0, bytesOut = 0;

  for (const [src, { role, trim, raw, sides }] of wanted) {
    const file = join(ROOT, decodeURIComponent(src));
    if (!existsSync(file)) { console.warn(`  missing photo (skipped): ${src}`); missing++; continue; }
    const data = readFileSync(file);
    bytesIn += data.length;
    const hash = createHash('sha1').update(data).update(role + (ROLES[role].cutBlack ? ':cut' : '') + (trim ? `:trim${trim}` : '') + (raw ? ':raw' : '') + (sides ? `:sides${sides}` : '')).digest('hex').slice(0, 8);
    const prev = old[src];
    const sizesNow = (w) => [...new Set(ROLES[role].widths.map((x) => Math.min(x, w)))].join(',');
    if (prev && prev.hash === hash && prev.variants.every(([, f]) => existsSync(join(ROOT, f))) && prev.variants.map(([v]) => v).join(',') === sizesNow(prev.w)) {
      if (!prev.ph && !ROLES[role].cutBlack) Object.assign(prev, await preview(join(ROOT, prev.variants[0][1])));
      manifest[src] = prev; prev.variants.forEach(([, f]) => keep.add(f)); skipped++;
      bytesOut += statSync(join(ROOT, prev.variants.at(-1)[1])).size;
      continue;
    }
    const { widths, quality, cutBlack } = ROLES[role];
    // honour camera orientation, then cut a caption strip off the bottom if asked
    const base = sharp(data, { failOn: 'none' });
    let image = sharp(await (raw ? base : base.rotate()).toBuffer());
    if (sides) {
      const m = await image.metadata();
      const cut = Math.round(m.width * sides);
      image = sharp(await image.extract({ left: cut, top: 0, width: m.width - 2 * cut, height: m.height }).toBuffer());
    }
    if (trim) {
      const m = await image.metadata();
      image = sharp(await image.extract({ left: 0, top: 0, width: m.width, height: Math.round(m.height * (1 - trim)) }).toBuffer());
    }
    if (cutBlack) image = await blackToTransparent(image);
    const { width: w, height: h } = await image.metadata();
    const targets = [...new Set(widths.map((x) => Math.min(x, w)))];
    const sub = join(OUT_DIR, dirname(src).replace(/^assets\/images\/?/, '').replace(/^\.$/, '').replace(/[^A-Za-z0-9/_-]+/g, '-'));
    mkdirSync(join(ROOT, sub), { recursive: true });
    const variants = [];
    for (const tw of targets) {
      const rel = `${sub}/${slug(basename(src))}-${hash}-${tw}.webp`.replace(/\\/g, '/').replace(/\/+/g, '/');
      await image.clone().resize({ width: tw, withoutEnlargement: true }).webp({ quality, effort: 5 }).toFile(join(ROOT, rel));
      variants.push([tw, rel]); keep.add(rel);
    }
    bytesOut += statSync(join(ROOT, variants.at(-1)[1])).size;
    manifest[src] = { hash, role, w, h, variants, ...(cutBlack ? {} : await preview(join(ROOT, variants[0][1]))) };
    made++;
  }

  // remove copies that are no longer used
  let removed = 0;
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (extname(e.name) === '.webp' && !keep.has(p.slice(ROOT.length + 1).replace(/\\/g, '/'))) { rmSync(p); removed++; }
    }
  };
  walk(join(ROOT, OUT_DIR));

  const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(MANIFEST, JSON.stringify(sorted, null, 1) + '\n');
  const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
  console.log(`${wanted.size} photos: ${made} converted, ${skipped} unchanged, ${missing} missing, ${removed} old copies removed.`);
  console.log(`Originals ${mb(bytesIn)} -> largest copies ${mb(bytesOut)}.`);
}

run().catch((e) => { console.error(e); process.exit(1); });
