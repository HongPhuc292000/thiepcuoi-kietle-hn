const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const portIndex = process.argv.indexOf('--port');
const port = Number(process.env.PORT || (portIndex >= 0 ? process.argv[portIndex + 1] : 3000));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg' };

const server = http.createServer((request, response) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
  catch { response.writeHead(400).end('Bad request'); return; }
  const relative = pathname === '/' || pathname === '/vi/mau-thiep/minimalism-do-dam/demo' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(root, relative);
  const allowed = ['index.html', 'app.js', 'guestbook.js', 'guestbook-config.js', 'styles.css'].includes(relative) || relative.startsWith('assets/');
  if (!file.startsWith(root + path.sep) || !allowed) { response.writeHead(404).end('Not found'); return; }
  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) { response.writeHead(404).end('Not found'); return; }
    response.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Content-Length': stat.size, 'X-Content-Type-Options': 'nosniff' });
    if (request.method === 'HEAD') response.end();
    else fs.createReadStream(file).pipe(response);
  });
});
server.listen(port, '127.0.0.1', () => console.log(`Thiệp cưới: http://localhost:${port}`));
server.on('error', error => { console.error(error.message); process.exitCode = 1; });
