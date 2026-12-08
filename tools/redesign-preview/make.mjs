// Makes a copy of the redesigned site that can be served from a subfolder of the live site
// (https://engineering.purdue.edu/IISL/redesign/), so it can be shown next to the current design.
//
//   node tools/redesign-preview/make.mjs [out folder]
//
// The copy holds the generated pages and the files they load. Links to the publication PDFs point to
// the live site's Publications/ folder instead of copying it. Every page gets "noindex", so search
// engines keep listing only the live site. Plain Node.js, no packages.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = resolve(process.argv[2] ?? join(tmpdir(), 'iisl-redesign-preview'));
const fail = (msg) => { console.error(msg); process.exit(1); };

// the pages must match data/
const check = spawnSync(process.execPath, [join(ROOT, 'site', 'build.mjs'), '--check'], { stdio: 'inherit' });
if (check.status !== 0) fail('Run "node site/build.mjs" first.');

if (existsSync(OUT)) rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'pages'), { recursive: true });

const NOINDEX = '\t<meta name="robots" content="noindex, nofollow" />\n';
const pages = ['index.html', ...readdirSync(join(ROOT, 'pages')).filter((f) => f.endsWith('.html')).map((f) => `pages/${f}`)];
for (const p of pages) {
  let s = readFileSync(join(ROOT, p), 'utf8');
  if (!s.includes('<meta charset="utf-8" />\n')) fail(`${p}: no charset line to put "noindex" after`);
  s = s.replace('<meta charset="utf-8" />\n', `<meta charset="utf-8" />\n${NOINDEX}`);
  // one folder deeper than the live site: publication PDFs come from the live Publications/ folder
  s = p.startsWith('pages/') ? s.split('"../Publications/').join('"../../Publications/') : s.split('"Publications/').join('"../Publications/');
  writeFileSync(join(OUT, p), s);
}

// the files the pages load (assets/videos only as far as a page uses it: the folder is large)
// (file times are kept, so robocopy uploads only the files that really changed)
cpSync(join(ROOT, 'favicon.png'), join(OUT, 'favicon.png'), { preserveTimestamps: true });
for (const d of ['site', 'fonts', 'vendor', 'opt']) cpSync(join(ROOT, 'assets', d), join(OUT, 'assets', d), { recursive: true, preserveTimestamps: true });

// every local link and image must resolve: inside the copy, or (PDFs) in the live site's folders
const missing = new Set(), brokenLive = new Set();
const live = (rel) => existsSync(join(ROOT, rel));   // the live site serves the repository's folders
for (const p of pages) {
  const s = readFileSync(join(OUT, p), 'utf8');
  const refs = [...s.matchAll(/\s(?:href|src|poster)="([^"]*)"/g)].map((m) => m[1])
    .concat([...s.matchAll(/\ssrcset="([^"]*)"/g)].flatMap((m) => m[1].split(',').map((x) => x.trim().split(/\s+/)[0])));
  for (const r of refs) {
    if (!r || /^(?:[a-z]+:|#|\/\/)/i.test(r)) continue;
    const path = decodeURIComponent(r.split(/[?#]/)[0]);
    if (!path) continue;
    const abs = resolve(join(OUT, dirname(p)), path);
    const inside = relative(OUT, abs);
    if (!inside.startsWith('..')) {
      if (existsSync(abs)) continue;
      const src = join(ROOT, inside);
      if (inside.startsWith(`assets${sep}videos${sep}`) && existsSync(src)) { mkdirSync(dirname(abs), { recursive: true }); cpSync(src, abs, { preserveTimestamps: true }); continue; }
      missing.add(`${p}: ${r}`);
    } else if (!live(relative(dirname(OUT), abs))) brokenLive.add(r);
  }
}
if (missing.size) fail(`Links that would not work:\n  ${[...missing].join('\n  ')}`);
// a file missing from the live site's folders is just as missing on the live site itself
if (brokenLive.size) console.warn(`Also broken on the live site (the file is not in the repository):\n  ${[...brokenLive].join('\n  ')}`);

let bytes = 0, files = 0;
const walk = (d) => { for (const f of readdirSync(d)) { const q = join(d, f); const st = statSync(q); if (st.isDirectory()) walk(q); else { bytes += st.size; files++; } } };
walk(OUT);
console.log(`Preview copy: ${OUT}\n${pages.length} pages, ${files} files, ${(bytes / 1048576).toFixed(1)} MB`);
