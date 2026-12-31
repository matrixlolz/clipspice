// The website on your own computer: npm start. It always shows your latest files.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../lib/node-canvas.js';
import { shelf, spicePage } from './pages.js';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.png': 'image/png' };
const FOLDERS = { engine: 'engine', fonts: 'fonts' };

export function serve(port) {
  const server = http.createServer((request, response) => {
    const send = (status, type, body) => { response.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }); response.end(body); };
    let url;
    try { url = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); } catch { return send(400, 'text/plain', 'Bad address'); }
    if (url === '/spices.json') return send(200, TYPES['.json'], JSON.stringify(shelf().map(({ id, json }) => ({ id, json }))));
    const one = /^\/s\/([a-z0-9-]+)\/$/.exec(url);
    if (one) {
      const all = shelf();
      const entry = all.find((s) => s.id === one[1]);
      return entry ? send(200, TYPES['.html'], spicePage(entry, all)) : send(404, 'text/plain', 'No such spice');
    }
    const parts = url.split('/').filter(Boolean);
    const base = path.join(ROOT, FOLDERS[parts[0]] ? '' : 'site');
    const file = path.join(base, url === '/' ? 'index.html' : path.normalize(url));
    if (!file.startsWith(base + path.sep) || !TYPES[path.extname(file)] || (base === ROOT && !FOLDERS[path.relative(ROOT, file).split(path.sep)[0]])) return send(404, 'text/plain', 'Nothing here');
    fs.readFile(file, (error, data) => (error ? send(404, 'text/plain', 'Nothing here') : send(200, TYPES[path.extname(file)], data)));
    return undefined;
  });
  return new Promise((resolve, reject) => {
    server.on('error', (error) => reject(error.code === 'EADDRINUSE' ? new Error(`Port ${port} is busy. Try: clipspice studio --port ${port + 1}`) : error));
    server.listen(port, '127.0.0.1', () => {
      console.log(`The shelf:  http://localhost:${port}/\nThe studio: http://localhost:${port}/studio.html\nReload the page after you change a file. Ctrl+C stops it.`);
      resolve(server);
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  serve(Number(process.env.PORT) || 4321).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
