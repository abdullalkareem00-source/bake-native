// node --test tests/e2e/module-events    (pnpm --filter @bake-native/e2e-tests module-events)
//
// Module events on the web in a real browser (Playwright Chromium): native.M.onX(listener) of a
// module whose web implementation is onX(emit) -> unsubscribe. Two listeners share one source; it
// stops after the last unsubscribe, and nothing arrives after that. The page is bundled by plain
// Vite from index.html + page.js and served from localhost.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { afterAll as after, beforeAll as before, test } from 'vitest';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { build } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
let out, server, origin, browser;

before(async () => {
  out = mkdtempSync(join(tmpdir(), 'bake-module-events-'));
  await build({
    root: here,
    base: './',
    configFile: false,
    logLevel: 'silent',
    build: { outDir: join(out, 'dist'), emptyOutDir: true, target: 'es2022', reportCompressedSize: false },
  });
  const types = { '.html': 'text/html', '.js': 'text/javascript' };
  server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    try {
      const body = readFileSync(join(out, 'dist', path === '/' ? 'index.html' : path));
      res.writeHead(200, { 'content-type': types[extname(path) || '.html'] ?? 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  origin = `http://localhost:${server.address().port}`;
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  server?.close();
  if (out) rmSync(out, { recursive: true, force: true });
});

test('two listeners, one source: it stops after the last unsubscribe', async () => {
  const page = await browser.newPage();
  await page.goto(origin);
  await page.waitForFunction(() => globalThis.Ticker);
  const r = await page.evaluate(async () => {
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    const a = [];
    const b = [];
    const offA = globalThis.Ticker.onTick((t) => a.push(t.n));
    const offB = globalThis.Ticker.onTick((t) => b.push(t.n));
    await wait(300);
    offA();
    offA();
    const aAtOff = a.length;
    await wait(300);
    offB();
    const emittedAtStop = globalThis.Ticker.emitted();
    const bAtOff = b.length;
    await wait(300);
    // Subscribing again starts the source again.
    const c = [];
    const offC = globalThis.Ticker.onTick((t) => c.push(t.n));
    await wait(200);
    offC();
    return { a, b, aAtOff, bAtOff, emittedAtStop, emittedLater: null, c, log: [...globalThis.eventLog] };
  });
  assert.ok(r.aAtOff >= 3, `a got ticks while subscribed (${r.aAtOff})`);
  assert.equal(r.a.length, r.aAtOff, 'nothing reaches a listener after its unsubscribe');
  assert.ok(r.bAtOff > r.aAtOff, 'b kept getting ticks after a left');
  assert.deepEqual(r.a, r.b.slice(0, r.a.length), 'both listeners saw the same values');
  assert.equal(r.b.length, r.bAtOff, 'nothing reaches b after the last unsubscribe');
  assert.ok(r.c.length >= 1 && r.c[0] > r.emittedAtStop, 'a new subscription starts the source again');
  assert.deepEqual(
    r.log,
    ['subscribe', 'unsubscribe', 'subscribe', 'unsubscribe'],
    'one source per subscription period',
  );
  await page.close();
});
