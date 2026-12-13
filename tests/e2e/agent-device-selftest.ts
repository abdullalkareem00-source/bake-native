import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { findPackageJSON } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createAgentDeviceClient, isAgentDeviceError } from 'agent-device';
import type * as Runner from './agent-device-runner.ts';

type Helpers = Pick<typeof Runner, 'ensureDaemon' | 'daemonRecord' | 'agentDeviceCommand'>;

const reason = (expected: string) => (error: unknown) =>
  isAgentDeviceError(error) && error.details?.reason === expected;

/** Exercise the actual CLI and SDK in a private state directory. No device is opened. */
export async function daemonSelftest({ ensureDaemon, daemonRecord, agentDeviceCommand }: Helpers) {
  const manifest = findPackageJSON('agent-device', import.meta.resolve('@e2e-dev/mobile'));
  assert.ok(manifest);
  const { bin, version } = JSON.parse(readFileSync(manifest, 'utf8'));
  const [node, cli] = agentDeviceCommand();
  assert.equal(node, process.execPath);
  assert.equal(realpathSync(cli), realpathSync(join(dirname(manifest), bin['agent-device'])));

  const dir = mkdtempSync(join(tmpdir(), 'bake-daemon-'));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('AGENT_DEVICE_')));
  // Use idle shutdown. On a busy Windows host the SDK can time out verifying the
  // process start timestamp, so an explicit stop can leave the daemon running.
  env.AGENT_DEVICE_DAEMON_IDLE_TIMEOUT_MS = '10000';
  const host = { env, cwd: dir };
  const client = (session: string, stateDir = dir) => createAgentDeviceClient({ session, stateDir }, { host });
  const first = client('bake-first');
  const second = client('bake-second');
  try {
    await assert.rejects(first.sessions.list(), reason('daemon-not-running'));
    assert.equal(daemonRecord(dir), null);
    const { pid } = ensureDaemon({ dir, env });
    assert.equal(daemonRecord(dir)?.version, version);
    assert.deepEqual(await Promise.all([first.sessions.list(), second.sessions.list()]), [[], []]);
    // Give another client a stale view of the same daemon without changing its real registration.
    const stale = join(dir, 'stale');
    mkdirSync(stale);
    writeFileSync(join(stale, 'daemon.json'), JSON.stringify({ ...daemonRecord(dir), version: '0.1.0' }));
    await Promise.all([
      assert.rejects(client('bake-stale', stale).sessions.list(), reason('daemon-incompatible')),
      assert.rejects(first.sessions.list({ signal: AbortSignal.abort() }), reason('request_canceled')),
      second.sessions.list(),
    ]);
    assert.equal(ensureDaemon({ dir, env }).pid, pid);
    assert.deepEqual(await second.sessions.list(), []);
  } finally {
    for (let attempt = 0; attempt < 100 && daemonRecord(dir); attempt++) await delay(250);
    assert.equal(daemonRecord(dir)?.pid, undefined, 'private daemon did not exit after its idle timeout');
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
  console.log('agent-device shared daemon selftest: ok');
}
