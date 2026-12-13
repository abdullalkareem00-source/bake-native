// Local HTTP + SSE streaming + binary PNG server for examples/streaming-chat.
// Zero external dependencies; serves both the API and dist/web at /.
//
//   node examples/streaming-chat/server.ts [--port 8791]
//
//   GET  /api/threads                  JSON list of threads
//   POST /api/chat/stream              Chunked text/event-stream (SSE) token stream
//   POST /api/chat                     Standard JSON response (non-streaming fetch check)
//   GET  /assets/avatar-assistant.png  Generated valid 48x48 PNG (async image decode check)
//   GET  /assets/preview-card.png      Generated valid 160x96 PNG (async attachment check)
//   GET  /assets/missing.png           404 JSON (image error check)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const portArgIdx = process.argv.indexOf('--port');
const port = portArgIdx >= 0 ? Number(process.argv[portArgIdx + 1]) : 8791;
const webDir = join(fileURLToPath(new URL('.', import.meta.url)), 'dist', 'web');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
};

// Minimal CRC32 + PNG encoder (zero dependencies) so E2E tests serve real binary PNGs over HTTP.
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[i] = c >>> 0;
}
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const body = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function makeSolidGradientPng(
  w: number,
  h: number,
  r0: number,
  g0: number,
  b0: number,
  r1: number,
  g1: number,
  b1: number,
): Buffer {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    const rowOff = y * (w * 4 + 1);
    raw[rowOff] = 0;
    const t = h > 1 ? y / (h - 1) : 0;
    for (let x = 0; x < w; x++) {
      const s = w > 1 ? x / (w - 1) : 0;
      const mix = (t + s) * 0.5;
      const p = rowOff + 1 + x * 4;
      raw[p] = Math.round(r0 + (r1 - r0) * mix);
      raw[p + 1] = Math.round(g0 + (g1 - g0) * mix);
      raw[p + 2] = Math.round(b0 + (b1 - b0) * mix);
      raw[p + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const AVATAR_PNG = makeSolidGradientPng(48, 48, 59, 130, 246, 139, 92, 246);
const PREVIEW_PNG = makeSolidGradientPng(160, 96, 16, 185, 129, 14, 165, 233);

const THREADS = [
  {
    id: 'parity',
    title: 'Desktop & Mobile Parity',
    model: 'Bake-Code-4',
    messages: [
      {
        id: 'm1',
        role: 'assistant',
        text: 'Welcome to BakeNative Streaming Chat. Send a prompt in Korean or English to test IME, streaming SSE, async images, accessibility, and CSS transforms.',
        thinking: 'Initialized GPUI & mobile streaming workspace.',
        attachmentUrl: '',
        attachmentAlt: '',
      },
    ],
  },
  {
    id: 'release',
    title: 'Release Checklist',
    model: 'Bake-Code-4',
    messages: [
      {
        id: 'm2',
        role: 'assistant',
        text: 'All targets share one source: web, iOS, Android, macOS, and Windows.',
        thinking: 'Checked cross-platform parity matrix.',
        attachmentUrl: '',
        attachmentAlt: '',
      },
    ],
  },
];

function readBody(req: any): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

export function startStreamingChatServer(listenPort = port) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-allow-headers': 'content-type,accept',
    };
    const json = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...cors });
      res.end(JSON.stringify(body));
    };

    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors);
      return res.end();
    }

    if (url.pathname === '/api/threads' && req.method === 'GET') {
      return json(200, { threads: THREADS });
    }

    if (url.pathname === '/assets/avatar-assistant.png') {
      res.writeHead(200, { 'content-type': 'image/png', 'content-length': String(AVATAR_PNG.length), ...cors });
      return res.end(AVATAR_PNG);
    }

    if (url.pathname === '/assets/preview-card.png') {
      res.writeHead(200, { 'content-type': 'image/png', 'content-length': String(PREVIEW_PNG.length), ...cors });
      return res.end(PREVIEW_PNG);
    }

    if (url.pathname === '/assets/missing.png') {
      return json(404, { error: 'image not found' });
    }

    if (url.pathname === '/api/chat' && req.method === 'POST') {
      const raw = await readBody(req);
      let prompt = '';
      try {
        prompt = JSON.parse(raw).prompt || '';
      } catch {}
      return json(200, {
        reply: `Echo: ${prompt}`,
        thinking: `Processed prompt (${prompt.length} chars)`,
        attachmentUrl: '/assets/preview-card.png',
        attachmentAlt: 'Streamed preview card',
      });
    }

    if (url.pathname === '/api/chat/stream' && req.method === 'POST') {
      const raw = await readBody(req);
      let prompt = '';
      let delayMs = 20;
      try {
        const parsed = JSON.parse(raw);
        prompt = String(parsed.prompt || '');
        if (typeof parsed.delayMs === 'number') delayMs = Math.max(0, Math.min(2000, parsed.delayMs));
      } catch {}

      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache',
        ...cors,
      });

      const tokens = [
        { type: 'thinking', text: `Analyzing "${prompt}" across desktop and mobile hosts...` },
        { type: 'delta', text: 'Streaming reply for: ' },
        { type: 'delta', text: prompt || '(empty)' },
        { type: 'delta', text: ' — verified over chunked SSE.' },
        { type: 'attachment', url: '/assets/preview-card.png', alt: 'Streamed preview card' },
        { type: 'done' },
      ];

      let closed = false;
      req.on('close', () => {
        closed = true;
      });
      for (const ev of tokens) {
        if (closed) break;
        res.write(`data: ${JSON.stringify(ev)}\n\n`);
        if (delayMs > 0 && ev.type !== 'done') {
          await new Promise((r) => setTimeout(r, delayMs));
        }
      }
      if (!closed) res.end();
      return;
    }

    // Serve built dist/web assets
    const file = normalize(join(webDir, url.pathname === '/' ? 'index.html' : url.pathname));
    if (file.startsWith(webDir)) {
      try {
        const body = await readFile(file);
        res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
        return res.end(body);
      } catch {}
    }

    json(404, { error: 'not found' });
  });

  return new Promise<{ server: ReturnType<typeof createServer>; port: number; url: string }>((resolve) => {
    server.listen(listenPort, '127.0.0.1', () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : listenPort;
      resolve({ server, port: actualPort, url: `http://127.0.0.1:${actualPort}` });
    });
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === normalize(process.argv[1])) {
  startStreamingChatServer(port).then(({ url }) => {
    console.log(`LISTENING ${url}`);
  });
}
