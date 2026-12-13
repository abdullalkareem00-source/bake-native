#!/usr/bin/env node
// Ends the iOS XCUITest runner an agent-device session started, after the session is closed.
//
//   node tests/e2e/agent-device-runner.ts cleanup --session <name> --udid <udid> [--dry-run]
//
// agent-device's `close` ends the session but keeps its runner (an `xcodebuild
// test-without-building ... AgentDeviceRunnerUITests` plus the AgentDeviceRunnerUITests-Runner
// app on the simulator) warm for the daemon to reuse, and stops it only after an idle timeout
// (AGENT_DEVICE_IOS_RUNNER_IDLE_STOP_MS, read by the shared daemon, 5 min by default). Meanwhile
// it holds the simulator, so the next run on it is disturbed. This stops exactly that runner:
//
// 1. If the session is still live on the simulator (an interrupted run), close it. If another
//    session owns the simulator, touch nothing (it may have taken the warm runner over).
// 2. The session's own runner.log (<state>/sessions/<session>/runner.log; e2e.dev's mobile engine
//    runs worker n as session <session>-<n>, so those too) names the runner: the
//    xcodebuild invocation's `-xctestrun <path>` (unique per runner: session-<udid>-owner-<daemon
//    pid>-...) and the runner app's `AgentDeviceRunnerUITests-Runner[<pid>:`.
// 3. A process is stopped only if `ps` shows it alive with that exact identity: xcodebuild with
//    that -xctestrun path, or the runner app pid running from this simulator's container. Never
//    by name, never the daemon, never another session's runner. SIGTERM, then SIGKILL after 5 s.
//
// Also here, for every run on a simulator (ios-target.ts calls them in the runner's main process):
//   lockSession(session)  one run per session name at a time (a second one is refused, or waits
//                         with E2E_SESSION_LOCK_WAIT_MS); the lock names the holder by pid and
//                         start time, so a lock left by a killed run is taken over.
//   ensureDaemon()        starts the shared daemon from a short-lived CLI before the tests, so it
//                         is not a child of this run's process tree (see the function).
import { execFileSync } from 'node:child_process';
import {
  closeSync,
  existsSync,
  linkSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** This workspace's agent-device CLI as [command, ...leading args]: the pnpm copy (patched, see
 *  patches/agent-device@*.patch) that @e2e-dev/mobile drives the daemon with, so every lane and
 *  every script runs the same agent-device. Falls back to `agent-device` on PATH. */
export function agentDeviceCommand() {
  try {
    const entry = fileURLToPath(import.meta.resolve('agent-device')); // <package>/dist/src/index.js
    const bin = join(dirname(entry), '..', '..', 'bin', 'agent-device.ts');
    if (existsSync(bin)) return [process.execPath, bin];
  } catch {
    /* not installed here */
  }
  return ['agent-device'];
}

/** `execFileSync` of this workspace's agent-device CLI. */
export function agentDevice(args, options) {
  const [command, ...lead] = agentDeviceCommand();
  return execFileSync(command, [...lead, ...args], options);
}

export const stateDir = () => process.env.AGENT_DEVICE_STATE_DIR || join(homedir(), '.agent-device');

/** The runner a session's runner.log names: xctestrun paths of its xcodebuild invocations (for
 *  this simulator) and the runner app pids. */
export function runnerIdentity(log, udid) {
  const xctestruns = [
    ...new Set([...log.matchAll(/-xctestrun\s+("?)([^"\s]+\.xctestrun)\1/g)].map((m) => m[2])),
  ].filter((p) => !udid || p.includes(`session-${udid}-`));
  const appPids = [...new Set([...log.matchAll(/AgentDeviceRunnerUITests-Runner\[(\d+):/g)].map((m) => Number(m[1])))];
  return { xctestruns, appPids };
}

/** `ps` rows as {pid, ppid, command}. */
export function processes() {
  const out = execFileSync('ps', ['-axww', '-o', 'pid=,ppid=,command='], { encoding: 'utf8', maxBuffer: 32 << 20 });
  return out
    .split('\n')
    .map((l) => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l))
    .filter(Boolean)
    .map((m) => ({ pid: Number(m[1]), ppid: Number(m[2]), command: m[3] }));
}

/** The live processes of that runner: its xcodebuild (exact -xctestrun path) and its runner app
 *  (a logged pid that still runs AgentDeviceRunnerUITests-Runner from this simulator). */
export function runnerProcesses({ xctestruns, appPids }, udid, ps = processes()) {
  const found = [];
  for (const p of ps) {
    if (p.pid === process.pid) continue;
    const xcodebuild =
      /\/xcodebuild\s/.test(p.command) &&
      p.command.includes('AgentDeviceRunnerUITests') &&
      xctestruns.some((x) => p.command.includes(`-xctestrun ${x}`) || p.command.includes(`-xctestrun "${x}"`));
    const app =
      appPids.includes(p.pid) &&
      p.command.includes('AgentDeviceRunnerUITests-Runner') &&
      p.command.includes(`/Devices/${udid}/`);
    if (xcodebuild || app) found.push({ ...p, kind: xcodebuild ? 'xcodebuild' : 'runner-app' });
  }
  return found;
}

/** `live session=<name>` of the simulator, or '' (none) / null (agent-device did not answer). */
export function liveSession(udid) {
  try {
    const out = agentDevice(['device', 'status', '--platform', 'ios', '--udid', udid], {
      encoding: 'utf8',
      timeout: 30000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return /live session=(\S+)/.exec(out)?.[1] ?? '';
  } catch {
    return null;
  }
}

/** Throws unless the simulator `udid` is booted and no agent-device session holds it (before a
 *  run installs or drives anything on it). */
export function checkFreeSimulator(udid) {
  const booted = execFileSync('xcrun', ['simctl', 'list', 'devices', 'booted'], { encoding: 'utf8', timeout: 30000 });
  if (!booted.includes(udid))
    throw new Error(`simulator ${udid} is not booted (boot an existing one; nothing here creates simulators)`);
  const owner = liveSession(udid);
  if (owner)
    throw new Error(`simulator ${udid} is in use (live session=${owner}); pick a free booted one with E2E_IOS_DEVICE`);
}

/** The settings every iOS run expects on the simulator (the baselines and the keyboard steps
 *  assume them): language, region and the first keyboard. A simulator someone switched (a Korean
 *  keyboard first, a Korean language) fails the run up front instead of skewing its results; fix it
 *  with `node agent-device-runner.ts sim-defaults --udid <udid> --fix` (it reboots the simulator). */
export const SIM_DEFAULTS = {
  AppleLanguages: ['en-US'],
  AppleLocale: 'en_US',
  AppleKeyboards: ['en_US@sw=QWERTY;hw=Automatic', 'emoji@sw=Emoji'],
};

function readDefault(udid, key) {
  try {
    const out = execFileSync('xcrun', ['simctl', 'spawn', udid, 'defaults', 'read', '-g', key], {
      encoding: 'utf8',
      timeout: 30000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const text = out.trim();
    if (!text.startsWith('(')) return text;
    // An array prints as `(\n    "a",\n    b\n)`: one item a line, quoted when it has to be.
    return text
      .slice(1, -1)
      .split('\n')
      .map((l) =>
        l
          .trim()
          .replace(/,$/, '')
          .replace(/^"(.*)"$/, '$1'),
      )
      .filter(Boolean);
  } catch {
    return undefined;
  }
}

/** What differs from SIM_DEFAULTS on `udid` (empty when it is set up), by key. */
export function simDefaultsIssues(udid) {
  const issues = [];
  const langs = readDefault(udid, 'AppleLanguages');
  if (!Array.isArray(langs) || langs[0] !== SIM_DEFAULTS.AppleLanguages[0])
    issues.push(`AppleLanguages ${JSON.stringify(langs)}`);
  const locale = readDefault(udid, 'AppleLocale');
  if (locale !== SIM_DEFAULTS.AppleLocale) issues.push(`AppleLocale ${JSON.stringify(locale)}`);
  const kbs = readDefault(udid, 'AppleKeyboards');
  // No list: the system's default for an en-US simulator. Otherwise the first must be US QWERTY.
  if (Array.isArray(kbs) && kbs.length && !kbs[0].startsWith('en_US@'))
    issues.push(`AppleKeyboards ${JSON.stringify(kbs)}`);
  return issues;
}

/** Fails when the simulator's language, region or first keyboard is not en-US; puts the
 *  appearance and text size back to light / large (no reboot needed; cells that test dark mode
 *  or a larger text size set their own). */
export function checkSimulatorDefaults(udid) {
  const issues = simDefaultsIssues(udid);
  if (issues.length) {
    throw new Error(
      `simulator ${udid} is not set up for the e2e runs: ${issues.join('; ')}. Fix it with ` +
        `node tests/e2e/agent-device-runner.ts sim-defaults --udid ${udid} --fix (reboots the simulator)`,
    );
  }
  execFileSync('xcrun', ['simctl', 'ui', udid, 'appearance', 'light'], { timeout: 30000 });
  execFileSync('xcrun', ['simctl', 'ui', udid, 'content_size', 'large'], { timeout: 30000 });
}

/** Writes SIM_DEFAULTS and reboots the simulator (it must not be in use). */
export function fixSimulatorDefaults(udid) {
  checkFreeSimulator(udid);
  const spawn = (...a) =>
    execFileSync('xcrun', ['simctl', 'spawn', udid, 'defaults', 'write', '-g', ...a], { timeout: 30000 });
  spawn('AppleLanguages', '-array', ...SIM_DEFAULTS.AppleLanguages);
  spawn('AppleLocale', '-string', SIM_DEFAULTS.AppleLocale);
  spawn('AppleKeyboards', '-array', ...SIM_DEFAULTS.AppleKeyboards);
  execFileSync('xcrun', ['simctl', 'shutdown', udid], { timeout: 120000 });
  execFileSync('xcrun', ['simctl', 'boot', udid], { timeout: 120000 });
  execFileSync('xcrun', ['simctl', 'bootstatus', udid], { timeout: 300000 });
}

/** The simulators the bake lanes run on (UDID prefixes): only these get the widget check. The bot
 *  simulators other projects drive are never checked or changed. */
export const BAKE_SIMULATORS = ['10AB9405', 'E9E906B7', 'F9268B21'];
export const BOT_SIMULATORS = ['0368C5D9', '055519A4', 'DE24571C'];
export const isBakeSimulator = (udid) => {
  const id = String(udid).toUpperCase();
  return BAKE_SIMULATORS.some((p) => id.startsWith(p)) && !BOT_SIMULATORS.some((p) => id.startsWith(p));
};

/** Home screen and Today widgets that must not be on an bake simulator, by their app. The system
 *  reloads a widget's timeline whenever the environment changes (a run switches appearance and
 *  text size per cell), and News's widget extension (NewsToday2) then spins at 65-93% CPU for
 *  minutes, which skews flicker and parity timing. Reminders' widget reloads the same way. */
export const QUIET_WIDGET_APPS = ['com.apple.news', 'com.apple.reminders'];

const iconStatePath = (udid) =>
  join(homedir(), 'Library/Developer/CoreSimulator/Devices', udid, 'data/Library/SpringBoard/IconState.plist');

/** `state` (IconState.plist as JSON) without the widgets of `apps`, in pages, stacks and the
 *  Today view; everything else stays as it is. `removed`: the widgets taken out. */
export function withoutWidgets(state, apps = QUIET_WIDGET_APPS) {
  const removed = [];
  const noisy = (o) =>
    o &&
    typeof o === 'object' &&
    !Array.isArray(o) &&
    o.elementType === 'widget' &&
    apps.includes(o.containerBundleIdentifier);
  const walk = (o) => {
    if (Array.isArray(o)) {
      return o
        .filter((x) => {
          if (noisy(x)) {
            removed.push(`${x.containerBundleIdentifier}/${x.widgetIdentifier}`);
            return false;
          }
          return true;
        })
        .map(walk);
    }
    if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, walk(v)]));
    return o;
  };
  return { state: walk(state), removed };
}

function readIconState(udid) {
  const f = iconStatePath(udid);
  if (!existsSync(f)) return null;
  return JSON.parse(
    execFileSync('plutil', ['-convert', 'json', '-o', '-', f], { encoding: 'utf8', maxBuffer: 16 << 20 }),
  );
}

/** The widgets QUIET_WIDGET_APPS has on the simulator's home screen (empty: none, or not an bake
 *  simulator). */
export function noisyWidgets(device) {
  const udid = resolveUdid(device);
  if (!isBakeSimulator(udid)) return [];
  const state = readIconState(udid);
  return state ? withoutWidgets(state).removed : [];
}

/** Fails when an bake simulator has a widget that reloads on every environment change (News,
 *  Reminders) on its home screen. Fix with `sim-widgets --udid <udid> --fix`. */
export function checkSimulatorWidgets(udid) {
  const found = noisyWidgets(udid);
  if (found.length) {
    throw new Error(
      `simulator ${udid} has widgets that reload on every appearance or text size change and take the CPU: ` +
        `${found.join(', ')}. Remove them with node tests/e2e/agent-device-runner.ts sim-widgets --udid ${udid} --fix ` +
        '(shuts the simulator down and boots it again)',
    );
  }
}

/** Takes those widgets off the home screen (nothing else in the layout changes): the simulator
 *  is shut down while SpringBoard's IconState.plist is rewritten, then booted again. It must not
 *  be in use; bake simulators only. */
export function fixSimulatorWidgets(udid) {
  if (!isBakeSimulator(udid))
    throw new Error(`${udid} is not an bake simulator (${BAKE_SIMULATORS.join(', ')}): not changed`);
  checkFreeSimulator(udid);
  execFileSync('xcrun', ['simctl', 'shutdown', udid], { timeout: 120000 });
  const state = readIconState(udid);
  if (state) {
    const { state: next, removed } = withoutWidgets(state);
    if (removed.length) {
      const f = iconStatePath(udid);
      const tmp = `${f}.bake-${process.pid}.json`;
      writeFileSync(tmp, JSON.stringify(next));
      execFileSync('plutil', ['-convert', 'binary1', '-o', f, tmp]);
      unlinkSync(tmp);
      console.log(`agent-device-runner: ${udid}: removed ${removed.join(', ')}`);
    }
  }
  execFileSync('xcrun', ['simctl', 'boot', udid], { timeout: 120000 });
  execFileSync('xcrun', ['simctl', 'bootstatus', udid], { timeout: 300000 });
}

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Stops `pid` if it still has `identity` (the ps row it was found with; guards pid reuse). */
async function stop(p, udid, identity, log) {
  const still = () => runnerProcesses(identity, udid).some((q) => q.pid === p.pid && q.command === p.command);
  if (!still()) return;
  log(`agent-device-runner: stopping ${p.kind} ${p.pid}`);
  try {
    process.kill(p.pid, 'SIGTERM');
  } catch {
    return;
  }
  for (let i = 0; i < 50 && alive(p.pid); i++) await sleep(100);
  if (alive(p.pid) && still()) {
    log(`agent-device-runner: ${p.kind} ${p.pid} ignored SIGTERM, SIGKILL`);
    try {
      process.kill(p.pid, 'SIGKILL');
    } catch {
      /* gone */
    }
  }
}

/** A simulator name (E2E_IOS_DEVICE may be one) -> its UDID, through the booted devices. */
export function resolveUdid(device) {
  if (/^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/i.test(device)) return device;
  try {
    const { devices } = JSON.parse(
      execFileSync('xcrun', ['simctl', 'list', 'devices', 'booted', '-j'], { encoding: 'utf8', timeout: 30000 }),
    );
    const hits = Object.values(devices)
      .flat()
      .filter((d) => d.name === device);
    return hits.length === 1 ? hits[0].udid : device;
  } catch {
    return device;
  }
}

/** The agent-device sessions a run with session name `session` uses: e2e.dev's mobile engine
 *  names each worker's session `<session>-<worker index>` (ek -> ek-0), so both forms. */
export function sessionsOf(session, names) {
  const worker = new RegExp(`^${session.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-\\d+$`);
  return names.filter((n) => n === session || worker.test(n));
}

const ours = (owner, sessions) => sessions.includes(owner);

/** Start time of `pid` in a fixed locale and time zone (the same string for every caller), or
 *  null when it is not running. */
export function processStartTime(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return null;
  try {
    if (process.platform === 'win32') {
      const script = `(Get-Process -Id ${pid} -ErrorAction Stop).StartTime.ToUniversalTime().Ticks`;
      const ticks = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
        encoding: 'utf8',
        timeout: 10000,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      return /^\d+$/.test(ticks) ? ticks : null;
    }
    const out = execFileSync('ps', ['-o', 'lstart=', '-p', String(pid)], {
      encoding: 'utf8',
      timeout: 10000,
      env: { ...process.env, LC_ALL: 'C', TZ: 'UTC' },
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return out.trim() || null;
  } catch {
    return null;
  }
}

/** Blocks this thread for `ms` (config files load synchronously). */
const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

const lockDir = (dir = stateDir()) => join(dir, 'bake-e2e-locks');
const lockFile = (session, dir) => join(lockDir(dir), `${session.replace(/[^A-Za-z0-9._-]/g, '_')}.lock`);

/** The holder of a session lock if it is still that process (pid alive with the recorded start
 *  time), else null (no lock, unreadable, or left by a run that is gone). */
export function lockHolder(file, startTimeOf = processStartTime) {
  let held;
  try {
    held = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
  if (!held || !Number.isInteger(held.pid)) return null;
  const now = startTimeOf(held.pid);
  return now !== null && now === held.startTime ? held : null;
}

/**
 * Takes the lock of session `session` for this process: a second run with the same session name
 * (the same agent-device sessions, runner.log and runner cleanup) is refused with the holder's
 * pid and directory, or waits up to `waitMs` (E2E_SESSION_LOCK_WAIT_MS) for it. A lock whose
 * holder is gone (killed run) is replaced. Returns `release()`, which removes the lock only while
 * it is still ours.
 */
export function lockSession(
  session,
  {
    device = '',
    dir = stateDir(),
    waitMs = Number(process.env.E2E_SESSION_LOCK_WAIT_MS) || 0,
    pid = process.pid,
    startTimeOf = processStartTime,
    log = (s) => console.error(s),
  } = {},
) {
  if (!session) throw new Error('lockSession needs a session name');
  mkdirSync(lockDir(dir), { recursive: true });
  const file = lockFile(session, dir);
  const me = { pid, startTime: startTimeOf(pid), session, device, cwd: process.cwd(), since: new Date().toISOString() };
  if (me.startTime === null) throw new Error(`lockSession: no start time for pid ${pid}`);
  const deadline = Date.now() + waitMs;
  for (let announced = false; ;) {
    try {
      const fd = openSync(file, 'wx');
      try {
        writeSync(fd, JSON.stringify(me));
      } finally {
        closeSync(fd);
      }
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    const holder = lockHolder(file, startTimeOf);
    if (!holder) {
      // Left by a run that is gone: move it aside atomically, so two runs that find it at once do
      // not both remove a fresh lock, then try again.
      // If another run replaced the stale lock with its own in between, what was moved is that
      // live lock: put it back (link fails if a third run already holds the name) and wait for it.
      const aside = `${file}.stale-${pid}`;
      try {
        renameSync(file, aside);
      } catch {
        continue; /* someone else moved it */
      }
      if (lockHolder(aside, startTimeOf)) {
        try {
          linkSync(aside, file);
        } catch {
          /* the name is taken again */
        }
      }
      try {
        unlinkSync(aside);
      } catch {
        /* gone */
      }
      continue;
    }
    const who = `pid ${holder.pid} (${holder.cwd ?? '?'}, since ${holder.since ?? '?'}${holder.device ? `, ${holder.device}` : ''})`;
    if (Date.now() >= deadline) {
      throw new Error(
        `e2e session "${session}" is already in use by ${who}. Wait for that run to finish, ` +
          'or give this run its own E2E_IOS_SESSION (or E2E_SESSION_LOCK_WAIT_MS to wait)',
      );
    }
    if (!announced) {
      log(
        `agent-device-runner: session "${session}" is in use by ${who}; waiting up to ${Math.round(waitMs / 1000)} s`,
      );
      announced = true;
    }
    sleepSync(Math.min(1000, Math.max(50, deadline - Date.now())));
  }
  return function release() {
    try {
      const held = JSON.parse(readFileSync(file, 'utf8'));
      if (held.pid === me.pid && held.startTime === me.startTime) unlinkSync(file);
    } catch {
      /* already gone */
    }
  };
}

/** The daemon a state directory names (daemon.json), or null. */
export function daemonRecord(dir = stateDir()) {
  try {
    const d = JSON.parse(readFileSync(join(dir, 'daemon.json'), 'utf8'));
    return Number.isInteger(d.pid) && d.pid > 0 ? d : null;
  } catch {
    return null;
  }
}

/** A warning when the daemon `pid` is still the child of a running process (it was started from
 *  inside a run and has not been handed to launchd), else null. */
export function daemonParentWarning(pid, ps = processes()) {
  const daemon = ps.find((p) => p.pid === pid);
  if (!daemon || daemon.ppid <= 1) return null;
  const parent = ps.find((p) => p.pid === daemon.ppid);
  return (
    `the shared agent-device daemon (pid ${pid}) is a child of pid ${daemon.ppid} (${(parent?.command ?? '?').slice(0, 120)}). ` +
    'If that process tree is killed (a tool timeout, a tree kill), the daemon and every session on it go with it. ' +
    'It hands over to launchd when that process exits; do not stop it yourself while others run on it.'
  );
}

/**
 * Makes sure the shared daemon runs and is not part of this run's process tree.
 *
 * agent-device starts its daemon detached (its own session and process group), so a SIGTERM to the
 * run's process group (`timeout`, Ctrl-C) does not reach it. But the daemon stays a child of the
 * process that started it until that process exits. When the first request comes from an e2e
 * worker (the SDK client in `mobile()`), the daemon is the worker's child for the whole run, and a
 * caller that kills the run's process tree (a tool or agent timeout walks children by ppid) kills
 * the daemon too, ending every other run's sessions. So the daemon is started here, before any
 * worker, by a short-lived `agent-device session list`: when that exits, the daemon belongs to
 * launchd. A daemon that is already running is used as it is (never restarted); if it is still
 * someone's child, that is reported.
 */
/** Daemon settings a run must not choose for the shared daemon: a client that asks for another
 *  transport or server mode retires the healthy daemon every other lane is using. */
export const SHARED_DAEMON_ENV = ['AGENT_DEVICE_DAEMON_TRANSPORT', 'AGENT_DEVICE_DAEMON_SERVER_MODE'];

/** Why `env` must not reach the shared daemon, or null. A private state directory may set them. */
export function sharedDaemonEnvIssue(env = process.env, dir = stateDir()) {
  if (env.AGENT_DEVICE_STATE_DIR && dir === env.AGENT_DEVICE_STATE_DIR) return null;
  const set = SHARED_DAEMON_ENV.filter((k) => env[k]);
  return set.length
    ? `${set.join(' and ')} ${set.length > 1 ? 'are' : 'is'} set: unset ${set.length > 1 ? 'them' : 'it'}, or run on your own AGENT_DEVICE_STATE_DIR. The shared daemon (~/.agent-device) serves every lane on this machine.`
    : null;
}

export function ensureDaemon({ dir = stateDir(), log = (s) => console.error(s), env = process.env } = {}) {
  const issue = sharedDaemonEnvIssue(env, dir);
  if (issue) throw new Error(`agent-device-runner: ${issue}`);
  try {
    agentDevice(['session', 'list', '--json'], {
      stdio: ['ignore', 'ignore', 'pipe'],
      timeout: 120000,
      env: { ...process.env, AGENT_DEVICE_STATE_DIR: dir },
    });
  } catch (e) {
    log(
      `agent-device-runner: could not start the agent-device daemon before the run (${String(e.message).split('\n')[0]}); the first test will start it`,
    );
    return null;
  }
  const record = daemonRecord(dir);
  if (!record) return null;
  const warning = daemonParentWarning(record.pid);
  if (warning) log(`agent-device-runner: ${warning}`);
  return { pid: record.pid, warning };
}

export async function cleanup({ session, udid: device, dryRun = false, log = (s) => console.error(s) }) {
  if (!session || !device) throw new Error('cleanup needs --session and --udid');
  const udid = resolveUdid(device);
  const dir = join(stateDir(), 'sessions');
  let names = [];
  try {
    names = readdirSync(dir);
  } catch {
    /* no state yet */
  }
  const sessions = sessionsOf(session, [...new Set([session, ...names])]);
  const owner = liveSession(udid);
  if (owner === null) log(`agent-device-runner: no answer from agent-device about ${udid}; checking the runner only`);
  else if (owner && !ours(owner, sessions) && !sessionsOf(session, [owner]).length) {
    log(`agent-device-runner: ${udid} is in use by session ${owner}; leaving its runner alone`);
    return { stopped: [], skipped: `owned by ${owner}` };
  } else if (owner) {
    log(`agent-device-runner: ${dryRun ? 'would close' : 'closing'} the session ${owner} left open`);
    if (!dryRun) {
      try {
        agentDevice(['close', '--session', owner], { stdio: ['ignore', 'ignore', 'inherit'], timeout: 60000 });
      } catch (e) {
        log(`agent-device-runner: close --session ${owner} failed (${e.message.split('\n')[0]})`);
      }
    }
  }
  const identity = { xctestruns: [], appPids: [] };
  for (const s of sessions) {
    const file = join(dir, s, 'runner.log');
    if (!existsSync(file)) continue;
    const id = runnerIdentity(readFileSync(file, 'utf8'), udid);
    identity.xctestruns.push(...id.xctestruns);
    identity.appPids.push(...id.appPids);
  }
  if (!identity.xctestruns.length && !identity.appPids.length)
    return { stopped: [], skipped: 'no runner.log', sessions };
  const found = runnerProcesses(identity, udid);
  if (!found.length) {
    log(`agent-device-runner: no runner of ${sessions.join(', ')} left on ${udid}`);
    return { stopped: [], identity, sessions };
  }
  // Taken over since the check above (a new session on the simulator): leave it.
  const again = owner === null ? null : liveSession(udid);
  if (again && !sessionsOf(session, [again]).length) {
    log(`agent-device-runner: ${udid} was taken by session ${again}; leaving the runner alone`);
    return { stopped: [], skipped: `owned by ${again}` };
  }
  if (dryRun) {
    for (const p of found) log(`agent-device-runner: would stop ${p.kind} ${p.pid}: ${p.command.slice(0, 160)}`);
    return { stopped: [], wouldStop: found, identity, sessions };
  }
  // xcodebuild first (it owns the test session), then the app if it outlived it.
  for (const p of found.sort((a, b) => (a.kind === 'xcodebuild' ? -1 : 1) - (b.kind === 'xcodebuild' ? -1 : 1)))
    await stop(p, udid, identity, log);
  const left = runnerProcesses(identity, udid);
  for (const p of left) log(`agent-device-runner: ${p.kind} ${p.pid} is still running`);
  if (!left.length)
    log(
      `agent-device-runner: stopped ${found.map((p) => `${p.kind} ${p.pid}`).join(', ')} (${sessions.join(', ')} on ${udid})`,
    );
  return { stopped: found.filter((p) => !left.some((q) => q.pid === p.pid)), left, identity, sessions };
}

function selftest() {
  const udid = 'AAAA-1111';
  const log = [
    'Command line invocation:',
    `    /Applications/Xcode.app/Contents/Developer/usr/bin/xcodebuild test-without-building -only-testing AgentDeviceRunnerUITests/RunnerTests/testCommand -xctestrun /s/AgentDeviceRunner.env.session-${udid}-owner-9-ab-1.xctestrun -destination "platform=iOS Simulator,id=${udid}"`,
    '2026-11-27 13:22:15.7 AgentDeviceRunnerUITests-Runner[52518:23997495] Running tests...',
  ].join('\n');
  const id = runnerIdentity(log, udid);
  const ps = [
    {
      pid: 10,
      ppid: 9,
      command: `/Applications/Xcode.app/Contents/Developer/usr/bin/xcodebuild test-without-building -only-testing AgentDeviceRunnerUITests/RunnerTests/testCommand -xctestrun /s/AgentDeviceRunner.env.session-${udid}-owner-9-ab-1.xctestrun -destination platform=iOS Simulator,id=${udid}`,
    },
    {
      pid: 11,
      ppid: 9,
      command: `/Applications/Xcode.app/Contents/Developer/usr/bin/xcodebuild test-without-building -only-testing AgentDeviceRunnerUITests/RunnerTests/testCommand -xctestrun /s/AgentDeviceRunner.env.session-${udid}-owner-9-ab-2.xctestrun`,
    },
    {
      pid: 52518,
      ppid: 1,
      command: `/Users/x/Library/Developer/CoreSimulator/Devices/${udid}/data/Containers/Bundle/Application/Z/AgentDeviceRunnerUITests-Runner.app/AgentDeviceRunnerUITests-Runner`,
    },
    { pid: 9, ppid: 1, command: 'node /usr/lib/node_modules/agent-device/bin/agent-device daemon' },
  ];
  const got = runnerProcesses(id, udid, ps)
    .map((p) => `${p.kind}:${p.pid}`)
    .join(',');
  const okFind = got === 'xcodebuild:10,runner-app:52518';
  // A reused pid that is no longer the runner app, and another simulator's runner, are not matched.
  const reused = runnerProcesses(id, udid, [
    { pid: 52518, ppid: 1, command: '/usr/bin/some-other-tool' },
    { pid: 12, ppid: 9, command: ps[0].command.replaceAll(udid, 'BBBB-2222') },
  ]);
  const names = sessionsOf('ek', ['ek', 'ek-0', 'ek-12', 'ek-x', 'ekk-0', 'bg-ek-0', 'e2e-ios-ek']).join(',');
  // The shared daemon's transport is never chosen by a run; a private state directory may.
  const shared = '/home/x/.agent-device';
  const okEnv =
    sharedDaemonEnvIssue({}, shared) === null &&
    /AGENT_DEVICE_DAEMON_TRANSPORT is set/.test(
      sharedDaemonEnvIssue({ [SHARED_DAEMON_ENV[0]]: 'http' }, shared) ?? '',
    ) &&
    sharedDaemonEnvIssue({ [SHARED_DAEMON_ENV[1]]: 'dual', AGENT_DEVICE_STATE_DIR: '/tmp/mine' }, '/tmp/mine') === null;
  const ok =
    okFind &&
    okEnv &&
    reused.length === 0 &&
    runnerIdentity(log, 'BBBB-2222').xctestruns.length === 0 &&
    names === 'ek,ek-0,ek-12';
  console.log(
    `agent-device-runner selftest: ${ok ? 'ok' : `FAIL (${got}, reused ${reused.length}, sessions ${names}, env ${okEnv})`}`,
  );
  return ok;
}

/** The session lock and the daemon parent check, on a temporary state directory (no daemon). */
async function lockSelftest() {
  const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'bake-e2e-lock-'));
  const fails = [];
  const check = (cond, what) => {
    if (!cond) fails.push(what);
  };
  const quiet = () => {};
  try {
    // Fake start times: pid 1001 and 1002 are "running", 1003 is gone.
    const starts = { 1001: 'A', 1002: 'B' };
    const startTimeOf = (p) => starts[p] ?? null;
    const opts = (pid, extra = {}) => ({ dir, pid, startTimeOf, log: quiet, waitMs: 0, ...extra });
    const release = lockSession('gu', opts(1001));
    let refused = null;
    try {
      lockSession('gu', opts(1002));
    } catch (e) {
      refused = e.message;
    }
    check(refused?.includes('pid 1001'), 'a second run with the same session is refused, naming the holder');
    const other = lockSession('bg-p', opts(1002));
    check(typeof other === 'function', 'another session name is not blocked');
    release();
    const again = lockSession('gu', opts(1002));
    check(typeof again === 'function', 'the lock is free after release');
    // A lock left by a run that is gone (pid not running, or pid reused by another process).
    writeFileSync(lockFile('stale', dir), JSON.stringify({ pid: 1003, startTime: 'C' }));
    check(typeof lockSession('stale', opts(1001)) === 'function', 'a lock of a dead pid is taken over');
    writeFileSync(lockFile('reused', dir), JSON.stringify({ pid: 1002, startTime: 'old' }));
    check(typeof lockSession('reused', opts(1001)) === 'function', 'a lock of a reused pid is taken over');
    // release() never removes a lock that is no longer ours.
    const r = lockSession('mine', opts(1001));
    writeFileSync(lockFile('mine', dir), JSON.stringify({ pid: 1002, startTime: 'B' }));
    r();
    check(lockHolder(lockFile('mine', dir), startTimeOf)?.pid === 1002, "release() leaves another holder's lock");
    // Waiting: the holder releases while the second run waits.
    lockSession('wait', opts(1001));
    const t0 = Date.now();
    const exiting = (p) => (p === 1001 && Date.now() > t0 + 300 ? null : startTimeOf(p)); // the holder exits after 300 ms
    check(
      typeof lockSession('wait', opts(1002, { waitMs: 3000, startTimeOf: exiting })) === 'function',
      'a waiting run gets the lock once the holder is gone',
    );
    // The real process: this pid's own start time is stable.
    const currentStart = processStartTime(process.pid);
    check(currentStart !== null && currentStart === processStartTime(process.pid), 'start time of this process');
    // Daemon parent: launchd-owned is fine, a running parent is reported.
    const ps = [
      { pid: 50, ppid: 1, command: 'node daemon.js' },
      { pid: 60, ppid: 40, command: 'node daemon.js' },
      { pid: 40, ppid: 30, command: 'node e2e worker' },
    ];
    check(daemonParentWarning(50, ps) === null, 'a daemon owned by launchd is not reported');
    check(daemonParentWarning(60, ps)?.includes('child of pid 40'), "a daemon that is a run's child is reported");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  console.log(`agent-device-runner lock selftest: ${fails.length ? `FAIL (${fails.join('; ')})` : 'ok'}`);
  return fails.length === 0;
}

/** The workspace's agent-device carries patches/agent-device@*.patch (markers of each change). */
function patchSelftest() {
  const want = {
    // Both the ordinary ensure and managed paths call the same patched daemon decision.
    'daemon-client-lifecycle.js': [
      'bakeSharedDaemonDecision',
      'AGENT_DEVICE_DAEMON_UNREACHABLE_GRACE_MS',
      'AGENT_DEVICE_DAEMON_REPLACE_MISMATCHED',
      'AGENT_DEVICE_DAEMON_TIMEOUT_RETIRE',
    ],
  };
  const missing = [];
  try {
    const dist = dirname(fileURLToPath(import.meta.resolve('agent-device')));
    for (const [file, markers] of Object.entries(want)) {
      const src = readFileSync(join(dist, file), 'utf8');
      missing.push(...markers.filter((m) => !src.includes(m)).map((m) => `${file}: ${m}`));
    }
  } catch (e) {
    console.log(`agent-device patch selftest: FAIL (${e.message})`);
    return false;
  }
  console.log(
    `agent-device patch selftest: ${missing.length ? `FAIL (missing ${missing.join(', ')}; run pnpm install)` : 'ok'}`,
  );
  return missing.length === 0;
}

/** withoutWidgets drops only News and Reminders widgets (pages, stacks, Today) and the bake /
 *  bot simulator lists keep bot simulators out. */
function widgetSelftest() {
  const w = (app, id) => ({ elementType: 'widget', containerBundleIdentifier: app, widgetIdentifier: id });
  const state = {
    iconLists: [
      [
        w('com.apple.Maps', 'maps'),
        { elements: [w('com.apple.mobilecal', 'cal'), w('com.apple.news', 'today')] },
        'com.apple.news',
      ],
    ],
    today: { iconLists: [[w('com.apple.reminders', 'com.apple.reminders.widget'), w('com.apple.Batteries', 'b')]] },
  };
  const { state: next, removed } = withoutWidgets(state);
  const fails = [];
  if (removed.join() !== 'com.apple.news/today,com.apple.reminders/com.apple.reminders.widget')
    fails.push(`removed ${removed}`);
  if (JSON.stringify(next.iconLists[0][1].elements) !== JSON.stringify([w('com.apple.mobilecal', 'cal')]))
    fails.push('stack');
  if (next.iconLists[0][2] !== 'com.apple.news') fails.push('app icon removed');
  if (next.today.iconLists[0].length !== 1) fails.push('today');
  if (
    !isBakeSimulator('10AB9405-035A-4243-8D85-154B641AA009') ||
    isBakeSimulator('0368C5D9-0000-0000-0000-000000000000')
  )
    fails.push('simulator lists');
  console.log(`agent-device-runner widget selftest: ${fails.length ? `FAIL (${fails.join('; ')})` : 'ok'}`);
  return !fails.length;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const argv = process.argv.slice(2);
  const opt = (n) => {
    const i = argv.indexOf(n);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  if (argv[0] === 'selftest' || argv.includes('--selftest')) {
    const results = [selftest(), await lockSelftest(), patchSelftest(), widgetSelftest()];
    process.exit(results.every(Boolean) ? 0 : 1);
  } else if (argv[0] === 'cleanup') {
    const r = await cleanup({ session: opt('--session'), udid: opt('--udid'), dryRun: argv.includes('--dry-run') });
    if (r.left?.length) process.exitCode = 1;
  } else if (argv[0] === 'sim-defaults') {
    const udid = opt('--udid');
    if (argv.includes('--fix')) fixSimulatorDefaults(udid);
    const issues = simDefaultsIssues(udid);
    console.log(
      issues.length
        ? `agent-device-runner: ${udid}: ${issues.join('; ')}`
        : `agent-device-runner: ${udid} is set up (en-US, US keyboard)`,
    );
    if (issues.length) process.exitCode = 1;
  } else if (argv[0] === 'sim-widgets') {
    const udid = opt('--udid');
    if (argv.includes('--fix')) fixSimulatorWidgets(udid);
    const found = noisyWidgets(udid);
    console.log(
      found.length
        ? `agent-device-runner: ${udid}: ${found.join(', ')}`
        : `agent-device-runner: ${udid} has no reloading widgets${isBakeSimulator(udid) ? '' : ' (not an bake simulator: not checked)'}`,
    );
    if (found.length) process.exitCode = 1;
  } else if (argv[0] === 'ensure-daemon') {
    const r = ensureDaemon();
    console.log(
      r
        ? `agent-device daemon pid ${r.pid}${r.warning ? ' (see the warning above)' : ', owned by launchd'}`
        : 'no agent-device daemon',
    );
  } else {
    console.error(
      'usage: agent-device-runner.ts cleanup --session <name> --udid <udid> [--dry-run] | sim-defaults --udid <udid> [--fix] | sim-widgets --udid <udid> [--fix] | ensure-daemon | selftest',
    );
    process.exitCode = 2;
  }
}
