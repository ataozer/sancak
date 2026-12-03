// Basit statik sunucu: node serve.mjs [port]  →  http://localhost:5178
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +process.argv[2] || 5178;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.json': 'application/json', '.css': 'text/css' };
http.createServer((req, res) => {
  if (req.method === 'POST' && req.url.startsWith('/__shot')) { // geliştirme: kareyi diske kaydet
    const name = (new URL(req.url, 'http://x').searchParams.get('n') || 'shot').replace(/[^\w-]/g, '');
    const chunks = []; req.on('data', c => chunks.push(c)); req.on('end', () => {
      const b64 = Buffer.concat(chunks).toString().split(',')[1] || '';
      fs.mkdirSync(path.join(ROOT, 'tools', 'shots'), { recursive: true });
      fs.writeFileSync(path.join(ROOT, 'tools', 'shots', name + '.jpg'), Buffer.from(b64, 'base64'));
      res.end('ok');
    }); return;
  }
  if (req.method === 'POST' && req.url.startsWith('/__file')) { // geliştirme: üretilen görseli mobile/ veya tools/ altına yaz
    const rel = new URL(req.url, 'http://x').searchParams.get('p') || '';
    const f = path.resolve(ROOT, rel);
    if (!(f.startsWith(path.join(ROOT, 'mobile') + path.sep) || f.startsWith(path.join(ROOT, 'tools') + path.sep)) || f.includes('node_modules')) { res.writeHead(403); return res.end(); }
    const chunks = []; req.on('data', c => chunks.push(c)); req.on('end', () => {
      const b64 = Buffer.concat(chunks).toString().split(',')[1] || '';
      fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(b64, 'base64')); res.end('ok');
    }); return;
  }
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || f.includes(path.sep + 'data' + path.sep) || f.includes(path.sep + 'node_modules' + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('yok'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}).listen(PORT, '127.0.0.1', () => console.log('Sancak: http://localhost:' + PORT));
