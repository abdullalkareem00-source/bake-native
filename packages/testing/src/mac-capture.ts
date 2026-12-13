// The macOS e2e engine's video and screenshots (bakeMac): what the window server composites for
// the app's window, through ScreenCaptureKit (tools/bake-mac `bake-mac-capture`), not the app's own
// report. Needs screen recording permission for the process the run starts from; without it the
// recorder exits 3 with the reason and every recording or screenshot fails the step (a test that
// needs a recording never passes on a missing one).
//   BAKE_MAC_CAPTURE_TOOL  the recorder binary (default: tools/bake-mac/.build/release/bake-mac-capture,
//                         `swift build -c release --package-path tools/bake-mac --product bake-mac-capture`)
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EngineError } from '@e2e-dev/core/engine';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const BUILD = 'swift build -c release --package-path tools/bake-mac --product bake-mac-capture';

/** The recorder binary, or an engine failure that says how to build it. */
export function macCaptureTool(env = process.env) {
  const tool = env.BAKE_MAC_CAPTURE_TOOL || join(repo, 'tools/bake-mac/.build/release/bake-mac-capture');
  if (!existsSync(tool))
    throw new EngineError('ENGINE_FAILURE', `bake-mac-capture: ${tool} is missing (${BUILD})`, { retryable: false });
  return tool;
}

/** Runs `tool args`, resolving `{ code, stdout, stderr }`. */
function run(tool: any, args: any, { timeoutMs = 30000 } = {}): Promise<{ code: any; stdout: string; stderr: string }> {
  return new Promise((done) => {
    const p = spawn(tool, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '',
      stderr = '';
    p.stdout.on('data', (d) => {
      stdout += d;
    });
    p.stderr.on('data', (d) => {
      stderr += d;
    });
    const t = setTimeout(() => p.kill('SIGKILL'), timeoutMs);
    p.on('exit', (code) => {
      clearTimeout(t);
      done({ code, stdout, stderr });
    });
  });
}

/** An EngineError from a recorder that failed: exit 3 is the missing permission, said as such. */
function captureError(what, code, stderr) {
  const why =
    stderr
      .trim()
      .split('\n')
      .filter((l) => l.startsWith('bake-mac-capture:'))
      .pop() ?? stderr.trim();
  return new EngineError('ENGINE_FAILURE', `${what}: ${why || `exit ${code}`}`, { retryable: false });
}

/**
 * `{ setDir, screenshot, startVideo, stopVideo }` for an engine's `artifacts`, recording the
 * window of `pid()` (the app the attempt launched). `setDir(artifactsDir)` from `startAttempt`.
 * Paths returned are relative to that directory, as the engine contract wants.
 */
export function macCapture({ pid, name = 'bakeMac', tool: toolPath }: any = {}) {
  let dir = null;
  let shots = 0,
    videos = 0;
  let recording = null;
  const appPid = () => {
    const p = pid();
    if (!p) throw new EngineError('ENGINE_FAILURE', `${name}: no app is running to capture`, { retryable: false });
    return p;
  };
  const tool = () => toolPath ?? macCaptureTool();
  const where = (sub, file) => {
    if (!dir) throw new EngineError('ENGINE_FAILURE', `${name}: no attempt directory`, { retryable: false });
    mkdirSync(join(dir, sub), { recursive: true });
    return join(sub, file);
  };
  return {
    setDir(d) {
      dir = d;
      shots = 0;
      videos = 0;
    },
    async screenshot(label) {
      const rel = where(
        'screenshots',
        `${String(++shots).padStart(3, '0')}-${(label ?? 'screen').replace(/[^\w.-]+/g, '_')}.png`,
      );
      const r = await run(tool(), ['screenshot', '--pid', String(appPid()), '--out', join(dir, rel)]);
      if (r.code !== 0) throw captureError(`${name}: screenshot`, r.code, r.stderr);
      return rel;
    },
    async startVideo() {
      if (recording)
        throw new EngineError('ENGINE_FAILURE', `${name}: a recording is already running`, { retryable: false });
      const rel = where('video', `${String(++videos).padStart(3, '0')}.mp4`);
      // stdin stays open: the recorder also stops when it closes (this process gone).
      const p = spawn(tool(), ['record', '--pid', String(appPid()), '--out', join(dir, rel)], {
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let stderr = '';
      p.stderr.on('data', (d) => {
        stderr += d;
      });
      const exited = new Promise((done) => p.on('exit', (code) => done(code)));
      const startedAt = await new Promise((done, fail) => {
        let out = '';
        const t = setTimeout(
          () =>
            fail(
              new EngineError('ENGINE_FAILURE', `${name}: the recording did not start within 15 s (${stderr.trim()})`, {
                retryable: false,
              }),
            ),
          15000,
        );
        p.stdout.on('data', (d) => {
          out += d;
          const m = /recording (\S+)/.exec(out);
          if (m) {
            clearTimeout(t);
            done(m[1]);
          }
        });
        exited.then((code) => {
          clearTimeout(t);
          fail(captureError(`${name}: recording`, code, stderr));
        });
      }).catch((e) => {
        p.kill('SIGKILL');
        throw e;
      });
      recording = { p, rel, startedAt, exited, stderr: () => stderr };
    },
    async stopVideo() {
      const r = recording;
      recording = null;
      if (!r) return [];
      r.p.kill('SIGINT');
      const code = await Promise.race([r.exited, new Promise((done) => setTimeout(() => done('timeout'), 30000))]);
      if (code === 'timeout') {
        r.p.kill('SIGKILL');
        throw new EngineError('ENGINE_FAILURE', `${name}: the recording did not finish within 30 s`, {
          retryable: false,
        });
      }
      if (code !== 0) throw captureError(`${name}: recording`, code, r.stderr());
      return [{ path: r.rel, startedAt: r.startedAt }];
    },
    /** Stops a recording an attempt left running (its file is dropped). */
    async abort() {
      const r = recording;
      recording = null;
      if (r) {
        r.p.kill('SIGINT');
        await Promise.race([r.exited, new Promise((done) => setTimeout(done, 10000))]);
      }
    },
  };
}
