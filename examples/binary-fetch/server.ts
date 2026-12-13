// Run with node examples/binary-fetch/server.ts. Set HOST to a LAN address for a remote device.
import { createServer } from 'node:http';
import { once } from 'node:events';
import { buffer } from 'node:stream/consumers';

const expected = Buffer.from([0, 255, 128, 10, 195, 40, 0]);

export async function startServer(host: string, port = 0) {
  const received: string[] = [];
  const server = createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return res.writeHead(204).end();
    if (req.method !== 'POST') return res.writeHead(405).end();
    try {
      const body = await buffer(req);
      if (req.url === '/upload') {
        const headers = { 'content-type': req.headers['content-type'] ?? '' };
        const form = await new Response(body, { headers }).formData();
        const files = form.getAll('images');
        const [sample, note] = files;
        if (
          form.get('label') === '파일' &&
          files.length === 2 &&
          sample instanceof File &&
          sample.name === 'sample.bin' &&
          sample.type === 'application/octet-stream' &&
          expected.equals(new Uint8Array(await sample.arrayBuffer())) &&
          note instanceof File &&
          note.name === 'note.txt' &&
          note.type === 'text/plain' &&
          (await note.text()) === 'hello'
        ) {
          received.push('upload');
          return res.end('2 files');
        }
      } else if (req.url === '/echo' && body.equals(expected)) {
        received.push('echo');
        res.setHeader('Content-Type', 'application/octet-stream');
        return res.end(body);
      }
    } catch {
      // Invalid multipart input is a failed upload.
    }
    res.writeHead(400).end();
  });
  server.listen(port, host);
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected a TCP address');
  return { url: 'http://' + host + ':' + address.port, received, close: () => server.close() };
}

if (import.meta.main) console.log((await startServer(process.env.HOST || '127.0.0.1', 8792)).url);
