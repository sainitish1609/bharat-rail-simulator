// Serves the built game (dist/) to the public: node scripts/public/serve.mjs [port] [folder]
// Listens on this machine only; a Cloudflare tunnel in front of it gives the public https address:
//   cloudflared tunnel --url http://127.0.0.1:5190
// Files only, GET/HEAD only, nothing outside the folder. Hashed files are cached for a year.
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.flac': 'audio/flac', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };

/** The file a request path means, or null (outside the folder, hidden, or not there). */
export function fileFor(root, url) {
  let path;
  try {
    path = decodeURIComponent(url.split('?')[0]);
  } catch {
    return null;
  }
  if (path.includes('\0') || path.split(/[\\/]/).some((p) => p.startsWith('.'))) return null;
  const full = normalize(join(root, path));
  if (full !== root && !full.startsWith(root + sep)) return null;
  for (const f of path.endsWith('/') ? [join(full, 'index.html')] : [full, `${full}.html`]) {
    try {
      const s = statSync(f);
      if (s.isFile()) return { file: f, size: s.size };
    } catch { /* try the next one */ }
  }
  return null;
}

export function serve(root) {
  return createServer((req, res) => {
    const head = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' };
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, head).end();
    const hit = fileFor(root, req.url);
    if (!hit) return res.writeHead(404, { ...head, 'Content-Type': 'text/plain' }).end('Not found');
    const forever = req.url.startsWith('/bundles/') || /[?&]v=/.test(req.url);
    head['Content-Type'] = TYPES[extname(hit.file).toLowerCase()] ?? 'application/octet-stream';
    head['Cache-Control'] = forever ? 'public, max-age=31536000, immutable' : hit.file.endsWith('.html') ? 'no-cache' : 'public, max-age=86400';
    head['Accept-Ranges'] = 'bytes';
    const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    const from = m ? +m[1] : 0;
    const to = m && m[2] ? Math.min(+m[2], hit.size - 1) : hit.size - 1;
    if (m && from > to) return res.writeHead(416, { ...head, 'Content-Range': `bytes */${hit.size}` }).end();
    if (m) head['Content-Range'] = `bytes ${from}-${to}/${hit.size}`;
    res.writeHead(m ? 206 : 200, { ...head, 'Content-Length': hit.size ? to - from + 1 : 0 });
    if (req.method === 'HEAD' || !hit.size) return res.end();
    const stream = createReadStream(hit.file, { start: from, end: to });
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    return stream.pipe(res);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2]) || 5190;
  serve(resolve(process.argv[3] ?? 'dist')).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`));
}
