// The local test server of examples/fetch: JSON on http://127.0.0.1:8787, and the web
// build (dist/web) at /. No dependencies.
//
//   node examples/fetch/server.ts [--port 8787]
//
//   GET /items.json?count=N   {items: [{id, name, price}...]} (count 1..50, default 5)
//   GET /slow                 answers after 5 s (the app's AbortSignal.timeout fires first)
//   anything else             404 JSON
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const port = Number(process.argv[process.argv.indexOf('--port') + 1]) || 8787;
const web = join(fileURLToPath(new URL('.', import.meta.url)), 'dist', 'web');
const NAMES = ['Apple', 'Banana', 'Cherry', 'Durian', 'Elderberry', 'Fig', 'Grape', 'Honeydew'];
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.ttf': 'font/ttf',
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const json = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify(body));
  };
  console.log(req.method, url.pathname + url.search, req.headers['user-agent'] ?? '');
  if (url.pathname === '/items.json') {
    const count = Math.min(50, Math.max(1, Number(url.searchParams.get('count')) || 5));
    return json(200, {
      items: Array.from({ length: count }, (_, i) => ({
        id: i + 1,
        name: `${NAMES[i % NAMES.length]} ${i + 1}`,
        price: 1.25 * (i + 1),
      })),
    });
  }
  if (url.pathname === '/slow') return setTimeout(() => json(200, { items: [] }), 5000);
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' });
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
  json(404, { error: 'not found' });
});
server.listen(port, '127.0.0.1', () => console.log(`examples/fetch server on http://127.0.0.1:${port}`));
