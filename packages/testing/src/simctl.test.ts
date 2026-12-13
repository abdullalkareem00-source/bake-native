// node --test packages/testing/src/simctl.test.ts
// simctlScreenshot: simctl always writes under the system temp directory, the PNG lands at the
// destination, a timed-out attempt is retried, other errors are not.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'vitest';
import { captureDir, displayFor, displaysIn, simctlDisplays, simctlScreenshot } from './simctl.ts';

const timeout = () => Object.assign(new Error('spawnSync xcrun ETIMEDOUT'), { code: 'ETIMEDOUT', signal: 'SIGKILL' });

test('captures go to the system volume, then to the destination', () => {
  const dest = mkdtempSync(join(tmpdir(), 'simctl-test-'));
  try {
    const calls = [];
    const out = join(dest, 'deep/dir/shot.png');
    simctlScreenshot('UDID', out, {
      args: ['--display=1'],
      timeoutMs: 1234,
      exec: (cmd, args, opts) => {
        calls.push({ cmd, args, opts });
        writeFileSync(args.at(-1), 'png');
        return '';
      },
    });
    assert.equal(readFileSync(out, 'utf8'), 'png');
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].args.slice(0, 5), ['simctl', 'io', 'UDID', 'screenshot', '--display=1']);
    assert.ok(calls[0].args.at(-1).startsWith(captureDir()));
    assert.ok(!captureDir().startsWith('/Volumes/'));
    assert.equal(calls[0].opts.timeout, 1234);
    assert.equal(calls[0].opts.killSignal, 'SIGKILL');
  } finally {
    rmSync(dest, { recursive: true, force: true });
  }
});

test('a timed-out attempt is retried', () => {
  const dest = mkdtempSync(join(tmpdir(), 'simctl-test-'));
  try {
    let n = 0;
    simctlScreenshot('UDID', join(dest, 'a.png'), {
      exec: (_c, args) => {
        if (++n === 1) throw timeout();
        writeFileSync(args.at(-1), 'x');
        return '';
      },
    });
    assert.equal(n, 2);
    n = 0;
    assert.throws(
      () =>
        simctlScreenshot('UDID', join(dest, 'b.png'), {
          attempts: 3,
          exec: () => {
            n++;
            throw timeout();
          },
        }),
      /did not answer .*3 attempts/,
    );
    assert.equal(n, 3);
    n = 0;
    assert.throws(
      () =>
        simctlScreenshot('UDID', join(dest, 'c.png'), {
          exec: () => {
            n++;
            throw new Error('Invalid device');
          },
        }),
      /Invalid device/,
    );
    assert.equal(n, 1);
  } finally {
    rmSync(dest, { recursive: true, force: true });
  }
});

const twoDisplays = () =>
  Object.assign(new Error('Command failed: xcrun simctl io UDID screenshot'), {
    status: 1,
    stderr:
      'An error was encountered processing the command (domain=NSPOSIXErrorDomain, code=22):\n' +
      'Cannot choose between 2 displays. Specify one with --display:\n' +
      '    --display=3  LCD-1 (primary-1) 2007x2853\n    --display=1  LCD (primary) 1398x2034\nInvalid argument\n',
  });

test('the displays simctl lists, and none for a one-display simulator', () => {
  assert.deepEqual(displaysIn(twoDisplays()), [
    { id: '3', width: 2007, height: 2853 },
    { id: '1', width: 1398, height: 2034 },
  ]);
  assert.equal(displaysIn(new Error('other')), null);
  assert.deepEqual(
    simctlDisplays('UDID', {
      exec: () => {
        throw twoDisplays();
      },
    }).map((d) => d.id),
    ['3', '1'],
  );
  assert.deepEqual(simctlDisplays('UDID', { exec: () => '' }), []);
  assert.throws(
    () =>
      simctlDisplays('UDID', {
        exec: () => {
          throw new Error('booted?');
        },
      }),
    /booted/,
  );
});

test('several displays: the one of the window size is picked (iPhone Duo)', () => {
  assert.equal(displayFor(twoDisplays(), [1398, 2034]), '1');
  assert.equal(displayFor(twoDisplays(), [2853, 2007]), '3');
  assert.equal(displayFor(twoDisplays(), [1179, 2556]), null);
  assert.equal(displayFor(new Error('other'), [1398, 2034]), null);
  const dest = mkdtempSync(join(tmpdir(), 'simctl-test-'));
  try {
    const seen = [];
    simctlScreenshot('UDID', join(dest, 'a.png'), {
      pixelSize: [1398, 2034],
      exec: (_c, args) => {
        seen.push(args.slice(4, -1));
        if (!args.some((a) => a.startsWith('--display'))) throw twoDisplays();
        writeFileSync(args.at(-1), 'x');
        return '';
      },
    });
    assert.deepEqual(seen, [[], ['--display=1']]);
    // Without a size (or with an explicit --display) the error is thrown as before.
    assert.throws(
      () =>
        simctlScreenshot('UDID', join(dest, 'b.png'), {
          exec: () => {
            throw twoDisplays();
          },
        }),
      /Command failed/,
    );
  } finally {
    rmSync(dest, { recursive: true, force: true });
  }
});
