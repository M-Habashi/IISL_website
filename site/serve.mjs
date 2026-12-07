#!/usr/bin/env node
// Local preview server that mirrors the live site's layout.
//
//   node site/serve.mjs            serve on http://localhost:8000/
//   node site/serve.mjs 8080       use another port
//
// Serves only what bat/clone_to_server.bat publishes: repository-only folders (data/, site/,
// tools/, bat/, unused/, .git, node_modules) and the root *.md files are hidden, and
// /publications_modern/ is served from publications_modern/dist/ as on the server
// (build it first with "npm ci && npm run build" in publications_modern/).
// Run "node site/build.mjs" before previewing so the pages match data/.
// Needs only Node.js (no npm packages).
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2]) || 8000;
const HOST = '127.0.0.1';

const HIDDEN_TOP = new Set(['data', 'site', 'tools', 'bat', 'unused', 'node_modules']);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.webp': 'image/webp', '.pdf': 'application/pdf', '.mp4': 'video/mp4',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.xml': 'application/xml',
};

function send(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

// URL path -> file on disk, or null if it is not part of the published site.
function resolvePath(urlPath) {
  let parts;
  try {
    parts = decodeURIComponent(urlPath.split('?')[0]).split('/').filter(Boolean);
  } catch {
    return null;
  }
  if (parts.some((p) => p === '..' || p.startsWith('.'))) return null;
  if (parts.length && HIDDEN_TOP.has(parts[0])) return null;
  if (parts.length === 1 && /\.md$/i.test(parts[0])) return null;
  // the server holds only the build; /publications_modern/dist/... (used on localhost) also works
  if (parts[0] === 'publications_modern' && parts[1] !== 'dist') parts.splice(1, 0, 'dist');
  const file = resolve(ROOT, ...parts);
  if (file !== ROOT && !file.startsWith(ROOT + sep)) return null;
  return file;
}

createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
  let file = resolvePath(req.url ?? '/');
  if (!file) return send(res, 404, 'Not found');
  let info;
  try {
    info = statSync(file);
    if (info.isDirectory()) {
      if (!req.url.split('?')[0].endsWith('/')) {
        res.writeHead(301, { Location: `${req.url.split('?')[0]}/` });
        return res.end();
      }
      file = join(file, 'index.html');
      info = statSync(file);
    }
  } catch {
    return send(res, 404, 'Not found');
  }
  res.writeHead(200, {
    'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': info.size,
    'Cache-Control': 'no-cache',
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
}).listen(PORT, HOST, () => {
  console.log(`Previewing the IISL site at http://localhost:${PORT}/  (Ctrl+C to stop)`);
});
