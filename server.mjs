// Serve the Vite build on PORT. Cache text with gzip and immutable hashed assets.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), 'dist');
const port = Number(process.env.PORT) || 3000;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};
const isCompressible = (type) => /^(text\/|application\/json|image\/svg)/.test(type);
const cache = new Map();

async function load(path) {
  if (cache.has(path)) return cache.get(path);
  const data = await readFile(path);
  const type = TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream';
  const entry = { data, type, gzip: isCompressible(type) ? gzipSync(data, { level: 9 }) : null };
  cache.set(path, entry);
  return entry;
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let path = normalize(join(root, decodeURIComponent(url.pathname)));
    if (!path.startsWith(root)) {
      res.writeHead(403).end();
      return;
    }
    const info = await stat(path).catch(() => null);
    if (!info && extname(path)) return res.writeHead(404).end();
    if (!info) path = join(root, 'index.html');
    else if (info.isDirectory()) {
      // City pages load their files relative to the directory: keep the trailing slash.
      if (!url.pathname.endsWith('/')) return res.writeHead(301, { Location: url.pathname + '/' + url.search }).end();
      path = join(path, 'index.html');
    }
    const { data, type, gzip } = await load(path);
    const useGzip = gzip && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': url.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      Vary: 'Accept-Encoding',
      ...(useGzip ? { 'Content-Encoding': 'gzip' } : {}),
    });
    res.end(req.method === 'HEAD' ? undefined : useGzip ? gzip : data);
  } catch (failure) {
    console.error(failure);
    res.writeHead(500).end('Internal server error');
  }
}).listen(port, '0.0.0.0', () => console.log(`Forma Urbis su http://0.0.0.0:${port}`));
