// The local image server of examples/images: 100 generated PNGs on
// http://127.0.0.1:8788, with HTTP cache headers, counting what it serves. No dependencies.
//
//   node examples/images/server.ts [--port 8788] [--max-age 3600]
//
//   GET /img/<n>.png   a 160 × 120 PNG (a gradient in its own hue), `Cache-Control: max-age`,
//                      `ETag`, `Last-Modified`; `If-None-Match` / `If-Modified-Since` → 304
//   GET /stats         {images, notModified, bytes} served since start / the last reset
//   POST /reset        zeroes the counters;  POST /max-age?s=N  changes max-age
//   anything else      the web build (dist/web), or 404
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

/** A w × h RGB PNG: a diagonal gradient around `hue` with a lighter disc in the middle. */
export function png(n, w = 160, h = 120) {
  const hue = (n * 137.508) % 360;
  const rgb = (hh, s, l) => {
    const a = s * Math.min(l, 1 - l);
    const f = (k) => {
      const x = (k + hh / 30) % 12;
      return Math.round(255 * (l - a * Math.max(-1, Math.min(x - 3, 9 - x, 1))));
    };
    return [f(0), f(8), f(4)];
  };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const t = (x / w + y / h) / 2;
      const d = Math.hypot(x - w / 2, y - h / 2) < h / 4;
      const [r, g, b] = rgb(hue + t * 40, 0.65, d ? 0.75 : 0.35 + t * 0.25);
      const i = y * (w * 3 + 1) + 1 + x * 3;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.ttf': 'font/ttf',
  '.png': 'image/png',
};
const LAST_MODIFIED = 'Wed, 25 Nov 2026 00:00:00 GMT';

export function start({ port = 8788, maxAge = 3600, quiet = false } = {}) {
  const web = join(fileURLToPath(new URL('.', import.meta.url)), 'dist', 'web');
  const stats = { images: 0, notModified: 0, bytes: 0, maxAge };
  const cache = new Map();
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (!quiet) console.log(req.method, url.pathname, req.headers['if-none-match'] ?? '');
    const m = /^\/img\/(\d+)\.png$/.exec(url.pathname);
    if (m) {
      const n = Number(m[1]);
      const etag = `"img-${n}-v1"`;
      const headers = {
        'cache-control': `public, max-age=${stats.maxAge}`,
        etag,
        'last-modified': LAST_MODIFIED,
        'access-control-allow-origin': '*',
      };
      if (req.headers['if-none-match'] === etag || req.headers['if-modified-since'] === LAST_MODIFIED) {
        stats.notModified++;
        res.writeHead(304, headers);
        return res.end();
      }
      if (!cache.has(n)) cache.set(n, png(n));
      const body = cache.get(n);
      stats.images++;
      stats.bytes += body.length;
      res.writeHead(200, { ...headers, 'content-type': 'image/png', 'content-length': body.length });
      return res.end(body);
    }
    if (url.pathname === '/stats') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(stats));
    }
    if (url.pathname === '/reset' && req.method === 'POST') {
      Object.assign(stats, { images: 0, notModified: 0, bytes: 0 });
      res.writeHead(204);
      return res.end();
    }
    if (url.pathname === '/max-age' && req.method === 'POST') {
      stats.maxAge = Number(url.searchParams.get('s')) || 0;
      res.writeHead(204);
      return res.end();
    }
    const file = normalize(join(web, url.pathname === '/' ? 'index.html' : url.pathname));
    if (file.startsWith(web)) {
      try {
        const body = await readFile(file);
        res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
        return res.end(body);
      } catch {}
    }
    res.writeHead(404);
    res.end();
  });
  return new Promise<{ server: typeof server; stats: typeof stats }>((done) =>
    server.listen(port, '127.0.0.1', () => done({ server, stats })),
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = (n, d) => {
    const i = process.argv.indexOf(n);
    return i >= 0 ? Number(process.argv[i + 1]) : d;
  };
  const { stats } = await start({ port: arg('--port', 8788), maxAge: arg('--max-age', 3600) });
  console.log(`examples/images server on http://127.0.0.1:${arg('--port', 8788)} (max-age ${stats.maxAge})`);
}
