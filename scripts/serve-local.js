const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const zlib = require('zlib');
const DIST = path.join(__dirname, '..', 'dist');
const PORT = process.env.PORT || 8888;

const rules = fs.readFileSync(path.join(DIST, '_redirects'), 'utf8')
  .split('\n').map(l => l.trim()).filter(Boolean)
  .map(l => { const p = l.split(/\s+/); return { from: p[0], to: p[1], status: parseInt(p[2], 10) || 301 }; });

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.svg': 'image/svg+xml', '.avif': 'image/avif',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.ico': 'image/x-icon'
};
const TEXT = new Set(['.html', '.css', '.js', '.json', '.txt', '.xml', '.svg']);

function cacheFor(p) {
  if (p.startsWith('/assets/fonts/') || p.startsWith('/assets/katex/')) return 'public, max-age=31536000, immutable';
  if (p.startsWith('/jee/assets/') || p.startsWith('/css/')) return 'public, max-age=31536000';
  if (/\.(webp|png)$/i.test(p)) return 'public, max-age=31536000';
  return 'public, max-age=0, must-revalidate';
}

function sendFile(req, res, file, pathname) {
  const ext = path.extname(file).toLowerCase();
  const headers = {
    'Content-Type': TYPES[ext] || 'application/octet-stream',
    'Cache-Control': cacheFor(pathname),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN'
  };
  const buf = fs.readFileSync(file);
  if (TEXT.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    const gz = zlib.gzipSync(buf);
    headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = gz.length;
    res.writeHead(200, headers);
    return res.end(gz);
  }
  headers['Content-Length'] = buf.length;
  res.writeHead(200, headers);
  res.end(buf);
}

http.createServer((req, res) => {
  const rawPath = decodeURIComponent(url.parse(req.url).pathname);
  // Netlify normalizes trailing slashes before matching rules.
  const pathname = rawPath === '/' ? '/' : rawPath.replace(/\/+$/, '');

  // Mirror Netlify's pretty-URL canonicalization: "/foo/" 301s to "/foo"
  // when the page is served from foo.html.
  if (rawPath !== '/' && rawPath.endsWith('/')) {
    const pretty = path.join(DIST, pathname.replace(/^\//, '') + '.html');
    if (fs.existsSync(pretty) && fs.statSync(pretty).isFile()) {
      res.writeHead(301, { Location: pathname });
      return res.end();
    }
  }

  for (const r of rules) {
    const from = r.from === '/' ? '/' : r.from.replace(/\/+$/, '');
    if (from !== pathname) continue;
    if (r.status === 200) {
      const f = path.join(DIST, r.to.replace(/^\//, ''));
      if (fs.existsSync(f) && fs.statSync(f).isFile()) return sendFile(req, res, f, r.to);
    } else {
      res.writeHead(r.status, { Location: r.to });
      return res.end();
    }
  }
  let f = path.join(DIST, pathname.replace(/^\//, ''));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (fs.existsSync(f) && fs.statSync(f).isFile()) return sendFile(req, res, f, pathname);
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('404 Not Found');
}).listen(PORT, () => console.log('Local Netlify mirror (gzip+cache) on http://localhost:' + PORT));
