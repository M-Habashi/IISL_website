// Small HTML helpers shared by the renderers.

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function link(url, innerHtml) {
  return url ? `<a href="${esc(url)}">${innerHtml}</a>` : innerHtml;
}

// Escape plain text and turn bare http(s) URLs into links.
export function linkify(text) {
  return esc(text).replace(/https?:\/\/[^\s<]+[^\s<.,;:)]/g, (u) => `<a href="${u}">${u}</a>`);
}

// Add a final period unless the visible text already ends with punctuation.
export function sentence(html) {
  const visible = html.replace(/<[^>]+>/g, '').replace(/&(?:[a-z]+|#\d+);/gi, '_').trim();
  return /[.?!]$/.test(visible) ? html : `${html}.`;
}

const ABSOLUTE = /^(?:[a-z][a-z0-9+.-]*:|#|\/)/i;

// Data files store paths relative to the site root (e.g. "assets/images/x.jpg").
// Prefix them for the page being rendered ("" for index.html, "../" for pages/*.html).
export function rebase(html, root) {
  if (!root) return html;
  return html.replace(/\b(src|href)="([^"]*)"/g, (all, attr, url) =>
    ABSOLUTE.test(url) || url === '' ? all : `${attr}="${root}${url}"`);
}

export function url(root, path) {
  return ABSOLUTE.test(path) ? path : `${root}${path}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// "2025-06-01" -> "1 June 2025"
export function formatDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return d ? `${d} ${MONTHS[m - 1]} ${y}` : m ? `${MONTHS[m - 1]} ${y}` : String(y);
}

export function indent(html, tabs) {
  const pad = '\t'.repeat(tabs);
  return html.split('\n').map((l) => (l ? pad + l : l)).join('\n');
}
