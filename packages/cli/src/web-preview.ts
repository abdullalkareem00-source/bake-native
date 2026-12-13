import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, relative, resolve } from 'node:path';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

export function mimeType(filePath: string): string {
  return MIME_TYPES[extname(filePath).toLowerCase()] ?? 'application/octet-stream';
}

/**
 * Resolve a URL pathname inside `dir`, rejecting path traversal outside `dir`.
 * Falls back to `index.html` for directory paths and extensionless SPA routes.
 */
export function resolveStaticFile(dir: string, urlPath: string): string | null {
  let pathname: string;
  try {
    pathname = decodeURIComponent(urlPath.split('?')[0] ?? '/');
  } catch {
    return null;
  }
  const root = resolve(dir);
  const rel = pathname.replace(/^\/+/, '');
  const candidate = resolve(root, rel);
  const check = relative(root, candidate);
  if (check.startsWith('..') || check === '..' || (check.length > 0 && resolve(root, check) !== candidate)) {
    return null;
  }
  if (existsSync(candidate)) {
    const stat = statSync(candidate);
    if (stat.isFile()) return candidate;
    if (stat.isDirectory()) {
      const nested = join(candidate, 'index.html');
      if (existsSync(nested) && statSync(nested).isFile()) return nested;
    }
  }
  if (!extname(pathname)) {
    const index = join(root, 'index.html');
    if (existsSync(index) && statSync(index).isFile()) return index;
  }
  return null;
}

export interface WebPreviewServer {
  readonly url: string;
  readonly port: number;
  readonly fellBack: boolean;
  close(): Promise<void>;
}

export async function startWebPreviewServer(opts: {
  dir: string;
  port?: number;
  portExplicit?: boolean;
  host?: string;
}): Promise<WebPreviewServer> {
  const host = opts.host ?? '127.0.0.1';
  const requestedPort = opts.port ?? 5180;
  const dir = resolve(opts.dir);

  const handle = (req: IncomingMessage, res: ServerResponse) => {
    const method = req.method ?? 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { allow: 'GET, HEAD' }).end();
      return;
    }
    const file = resolveStaticFile(dir, req.url ?? '/');
    if (!file) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not Found');
      return;
    }
    res.writeHead(200, {
      'content-type': mimeType(file),
      'cache-control': 'no-cache',
    });
    if (method === 'HEAD') {
      res.end();
      return;
    }
    createReadStream(file).pipe(res);
  };

  const server = createServer(handle);
  let fellBack = false;
  const port = await new Promise<number>((done, fail) => {
    const onError = (e: NodeJS.ErrnoException) => {
      if (e.code !== 'EADDRINUSE' || requestedPort === 0 || opts.portExplicit) return fail(e);
      fellBack = true;
      server.once('error', fail);
      server.listen(0, host, () => done((server.address() as AddressInfo).port));
    };
    server.once('error', onError);
    server.listen(requestedPort, host, () => {
      server.off('error', onError);
      done((server.address() as AddressInfo).port);
    });
  });

  const url = `http://localhost:${port}/`;
  return {
    url,
    port,
    fellBack,
    async close() {
      server.closeAllConnections?.();
      await new Promise<void>((done) => server.close(() => done()));
    },
  };
}
