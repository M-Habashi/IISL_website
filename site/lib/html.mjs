// Small HTML helpers shared by the renderers.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Escape plain text and turn bare http(s) URLs into links.
export function linkify(text) {
  return esc(text).replace(/https?:\/\/[^\s<]+[^\s<.,;:)]/g, (u) => `<a class="link" href="${u}">${u}</a>`);
}

// Add a final period unless the visible text already ends with punctuation.
export function sentence(html) {
  const visible = html.replace(/<[^>]+>/g, '').replace(/&(?:[a-z]+|#\d+);/gi, '_').trim();
  return /[.?!]$/.test(visible) ? html : `${html}.`;
}

const ABSOLUTE = /^(?:[a-z][a-z0-9+.-]*:|#|\/)/i;

// Data files store paths relative to the site root (e.g. "assets/images/x.jpg").
export function url(root, path) {
  return ABSOLUTE.test(path) ? path : root + encodeURI(decodeURI(path));
}

// Prefix root-relative src/href inside a stored HTML snippet for the page being rendered.
export function rebase(html, root) {
  if (!root) return html;
  return html.replace(/\b(src|href)="([^"]*)"/g, (all, attr, u) =>
    ABSOLUTE.test(u) || u === '' ? all : `${attr}="${root}${u}"`);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// "2025-06-01" -> "1 June 2025"
export function formatDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return d ? `${d} ${MONTHS[m - 1]} ${y}` : m ? `${MONTHS[m - 1]} ${y}` : String(y);
}

export const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();

export function truncate(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.]$/, '')}…`;
}

/**
 * Image helper. Uses the small WebP copies listed in data/image-manifest.json
 * (made by tools/optimize-images) and falls back to the original file.
 */
export function createImages(rootDir) {
  const file = join(rootDir, 'data', 'image-manifest.json');
  const manifest = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const exists = (src) => Boolean(src) && (src in manifest || existsSync(join(rootDir, decodeURI(src))));

  /** @param {string} src @param {{root:string, alt?:string, sizes?:string, cls?:string, eager?:boolean, style?:string}} o */
  function img(src, o) {
    const cls = o.cls ? ` class="${o.cls}"` : '';
    const load = o.eager ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"';
    const m = manifest[src];
    if (!m) return `<img${cls} src="${url(o.root, src)}" alt="${esc(o.alt ?? '')}"${o.style ? ` style="${o.style}"` : ''}${load} />`;
    const srcset = m.variants.map(([w, f]) => `${o.root}${f} ${w}w`).join(', ');
    const fallback = m.variants[Math.min(1, m.variants.length - 1)][1];
    // a tiny preview of the photo and its average colour show until it has loaded (site.css, site.js)
    const style = [m.ph && `--ph:url(${m.ph});--phc:${m.color}`, o.style].filter(Boolean).join(';');
    return `<img${cls} src="${o.root}${fallback}" srcset="${srcset}" sizes="${o.sizes ?? '100vw'}" width="${m.w}" height="${m.h}" alt="${esc(o.alt ?? '')}"${m.ph ? ' data-ph' : ''}${style ? ` style="${style}"` : ''}${load} />`;
  }
  const largest = (src, root) => (manifest[src] ? root + manifest[src].variants.at(-1)[1] : url(root, src));
  const smallest = (src, root) => (manifest[src] ? root + manifest[src].variants[0][1] : url(root, src));
  const srcset = (src, root) => (manifest[src] ? manifest[src].variants.map(([w, f]) => `${root}${f} ${w}w`).join(', ') : '');
  return { img, exists, largest, smallest, srcset, size: (src) => manifest[src] ? [manifest[src].w, manifest[src].h] : null };
}
