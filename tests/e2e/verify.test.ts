import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, onTestFinished } from 'vitest';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { captureVerification } from '../../packages/cli/internal/verify-capture.ts';
import { connect } from '../../packages/cli/cli/client.ts';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const verifier = join(repo, 'tools/verify-app.ts');

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'bake-verify-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test('the repository verifier runs app E2E and reports first-screen regressions', { timeout: 120_000 }, (t) => {
  const root = fixture(t);
  mkdirSync(join(root, 'src'));
  mkdirSync(join(root, 'node_modules/@e2e-dev'), { recursive: true });
  mkdirSync(join(root, 'node_modules/@bake-native'));
  for (const name of ['vite', 'octane', '@bake-native/octane'])
    symlinkSync(join(repo, 'node_modules', name), join(root, 'node_modules', name), 'junction');
  for (const name of ['e2e', '@e2e-dev/web', 'playwright', '@bake-native/testing'])
    symlinkSync(join(repo, 'tests/e2e/node_modules', name), join(root, 'node_modules', name), 'junction');
  writeFileSync(join(root, 'package.json'), '{"name":"verify-fixture","type":"module"}\n');
  writeFileSync(
    join(root, 'src/App.tsrx'),
    `export default function App() @{
    <main>
      <button type="button"></button>
      <p class="faint">Low contrast text</p>
      <p class="clipped">The quick brown fox</p>
    </main>
  }`,
  );
  writeFileSync(
    join(root, 'src/styles.css'),
    `
    body { background: white; }
    .faint { color: #aaa; }
    @media (prefers-color-scheme: dark) { body { background: #111; } }
    .clipped { width: 175px; overflow: hidden; white-space: nowrap; font-size: 1rem; }
  `,
  );
  const config = join(root, 'e2e.config.mjs');
  writeFileSync(
    config,
    `
    import { join } from 'node:path';
    import { web } from '@e2e-dev/web';
    import { webTarget } from '@bake-native/testing/targets';
    export default {
      tests: ['smoke.e2e.ts'],
      targets: [webTarget(web, { browser: 'chromium', root: join(process.env.BAKE_VERIFY_BUNDLES, 'web') })],
      workers: 1,
      retries: 0,
    };
  `,
  );
  writeFileSync(
    join(root, 'smoke.e2e.ts'),
    `
    import { expect, test } from 'e2e';
    test('shows the first screen', async ({ app, screen }) => {
      await app.open('/');
      await expect(screen.getByText('Low contrast text')).toBeVisible();
    });
  `,
  );
  const run = (...flags) => {
    const result = spawnSync(process.execPath, [verifier, '--root', root, '--json', ...flags], {
      encoding: 'utf8',
      timeout: 55_000,
    });
    assert.ifError(result.error);
    assert.doesNotThrow(() => JSON.parse(result.stdout), result.stderr);
    return { code: result.status, report: JSON.parse(result.stdout) };
  };

  const normal = run();
  assert.equal(normal.code, 0, JSON.stringify(normal.report));
  assert.equal(normal.report.status, 'findings');
  assert.equal(normal.report.stages.find((stage) => stage.name === 'e2e').status, 'passed');
  assert.equal(normal.report.captures.length, 9);
  for (const capture of normal.report.captures) {
    const { width, height } = PNG.sync.read(readFileSync(capture.png));
    assert.deepEqual([width, height], [capture.width, capture.height], capture.cell);
    assert.ok(existsSync(capture.evidence), capture.cell);
  }
  for (const check of ['a11y.name', 'a11y.contrast', 'text.overflow'])
    assert.ok(
      normal.report.findings.some((finding) => finding.check === check),
      JSON.stringify(normal.report.findings),
    );
  const corner = (cell) => {
    const capture = normal.report.captures.find((capture) => capture.cell === cell);
    return [...PNG.sync.read(readFileSync(capture.png)).data.subarray(0, 3)];
  };
  assert.deepEqual(corner('web-phone-light'), [255, 255, 255]);
  assert.deepEqual(corner('web-phone-dark'), [17, 17, 17]);
  assert.equal(run('--strict').code, 1);

  writeFileSync(
    join(root, 'smoke.e2e.ts'),
    `
    import { test } from 'e2e';
    test('a failing app test', async () => { throw new Error('regression'); });
  `,
  );
  const failed = run();
  assert.equal(failed.code, 0, JSON.stringify(failed.report));
  assert.equal(failed.report.stages.find((stage) => stage.name === 'e2e').status, 'findings');

  const missing = run('--e2e-config', 'missing.config.mjs');
  assert.equal(missing.code, 2);
  assert.match(missing.report.stages.find((stage) => stage.name === 'e2e').detail, /E2E config missing/);

  writeFileSync(join(root, 'src/App.tsrx'), 'import "./missing.js"; export default function App() @{ <main /> }');
  const broken = run();
  assert.equal(broken.code, 2);
  assert.match(broken.report.stages.find((stage) => stage.name === 'build').detail, /missing\.js/);
  assert.equal(broken.report.captures.length, 0);
});

test('verify captures through native inspect and finds a box shift against Chromium', async (t) => {
  const root = fixture(t);
  const bundle = join(root, 'bundles');
  const artifacts = join(root, 'artifacts');
  mkdirSync(join(bundle, 'web'), { recursive: true });
  mkdirSync(artifacts);
  writeFileSync(
    join(bundle, 'web/index.html'),
    `
    <div id="root"><div style="position: absolute; left: 2px; top: 4px; width: 12px; height: 16px; background: black;"></div></div>
  `,
  );
  // A simulated debug host on the real inspect transport. Dark alone contains the 4px drift.
  let scheme;
  const server = createServer((socket) => {
    let request = '';
    socket.setEncoding('utf8');
    socket.on('data', (data) => {
      request += data;
      if (!request.endsWith('\n')) return;
      const query = JSON.parse(request);
      assert.equal(query.token, 'fixture');
      const x = scheme === 'dark' ? 6 : 2;
      let reply;
      switch (query.query) {
        case 'prefer':
          scheme = query.scheme;
          reply = {};
          break;
        case 'capture': {
          const png = new PNG({ width: 64, height: 64 });
          png.data.fill(255);
          for (let y = 4; y < 20; y++)
            for (let column = x; column < x + 12; column++) {
              const offset = (y * 64 + column) * 4;
              png.data.fill(0, offset, offset + 3);
            }
          writeFileSync(query.path, PNG.sync.write(png));
          reply = { width: 64, height: 64, scale: 1 };
          break;
        }
        case 'layout_dump':
          reply = { nodes: [{ path: '0', tag: 'div', rect: [x, 4, 12, 16], background: '#000000ff' }] };
          break;
        case 'layout':
          reply = { canvasBackground: '#ffffffff' };
          break;
        case 'a11y':
          reply = { root: { role: 'document' } };
          break;
        case 'errors':
          reply = { count: 0, js_stopped: false, errors: [] };
          break;
        default:
          assert.fail(query.query);
      }
      socket.end(JSON.stringify({ status: 0, reply }) + '\n');
    });
  });
  await new Promise((ready, reject) => server.once('error', reject).listen(0, '127.0.0.1', ready));
  onTestFinished(() => new Promise((done) => server.close(done)));
  writeFileSync(
    join(root, `${process.pid}.json`),
    JSON.stringify({
      port: server.address().port,
      pid: process.pid,
      platform: 'macos',
      token: 'fixture',
    }),
  );
  writeFileSync(
    join(root, 'bake.verify.ts'),
    `
    import { writeFileSync } from 'node:fs';
    export default ({ target, size }) => {
      if (target !== 'mac' || size !== 'desktop') throw new Error('unexpected native target or size');
      return {
        pid: ${process.pid}, env: { BAKE_INSPECT_DIR: ${JSON.stringify(root)} },
        close: () => writeFileSync(${JSON.stringify(join(root, 'closed'))}, '')
      };
    };
  `,
  );
  const captures = [];
  const findings = [];
  await captureVerification({
    root,
    artifacts,
    bundle,
    targets: ['mac'],
    connect,
    captures,
    findings,
    require: createRequire(import.meta.url),
    stage: async (_name, work) => {
      await work();
      return true;
    },
  });
  assert.ok(existsSync(join(root, 'closed')));
  assert.equal(captures.length, 6);
  assert.deepEqual(
    findings.map(({ check, cell }) => [check, cell]),
    [
      ['parity.rect', 'mac-desktop-dark'],
      ['parity.pixel', 'mac-desktop-dark'],
    ],
  );
  const { parity } = JSON.parse(readFileSync(join(artifacts, 'mac-desktop-dark.json'), 'utf8'));
  assert.equal(parity.rects.failed[0].delta, 4);
  assert.ok(parity.pixels.diffPixels > 0);
  assert.ok(existsSync(parity.diff));
});
