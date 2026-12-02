// Server locale per provare la PWA costruita in web-build/ (le pagine sconosciute tornano a index.html).
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'web-build');
const port = Number(process.env.PORT) || 8095;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.svg': 'image/svg+xml',
};

createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  let file = join(dir, path);
  if (!file.startsWith(dir)) return res.writeHead(403).end();
  if (!existsSync(file) || statSync(file).isDirectory()) {
    if (extname(path)) return res.writeHead(404).end();
    file = join(dir, 'index.html');
  }
  const headers = { 'Content-Type': types[extname(file)] || 'application/octet-stream' };
  if (file.endsWith('sw.js') || file.endsWith('index.html')) headers['Cache-Control'] = 'no-cache';
  res.writeHead(200, headers).end(readFileSync(file));
}).listen(port, '127.0.0.1', () => console.log(`Carify PWA su http://localhost:${port}`));
