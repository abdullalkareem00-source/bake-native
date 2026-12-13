import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

/** Default time limit of each external tool `bake` runs, in seconds. Generous: a hit means the tool
 *  is stuck, not slow. BAKE_TOOL_TIMEOUT_<NAME> (bake-css-lint -> BAKE_TOOL_TIMEOUT_BAKE_CSS_LINT) sets
 *  one tool's limit, BAKE_TOOL_TIMEOUT every tool's; 0 turns the limit off. */
export const TOOL_TIMEOUTS: Record<string, number> = {
  'bake-css-lint': 5 * 60,
  hermesc: 10 * 60,
  'bake-frame': 10 * 60,
  'bake-snap': 10 * 60,
};
const DEFAULT_TIMEOUT = 5 * 60;

export interface RunToolOptions {
  /** Bytes or text the tool reads on stdin. Written to a temporary file that becomes the tool's
   *  stdin: a file has no writer to wait for, so the tool always reads to EOF. Without `input`
   *  stdin is closed (`ignore`): no tool ever waits on the terminal or on a parent's pipe. */
  input?: string | Buffer;
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  /** 'ignore' drops stdout (hermesc writes its output to a file). */
  stdout?: 'pipe' | 'ignore';
  /** 'inherit' shows the tool's stderr as it runs (bake snap); failures then carry no stderr. */
  stderr?: 'pipe' | 'inherit';
  /** Per stream (stdout and stderr), default 256 MiB. */
  maxBuffer?: number;
  /** Seconds; overrides the defaults and the environment (tests). */
  timeoutSec?: number;
}

/** Thrown when a tool exits non-zero, is killed, or runs past its limit. `stdout` / `stderr` carry
 *  what it wrote (as execFileSync's errors do). */
export class ToolError extends Error {
  constructor(
    message: string,
    readonly tool: string,
    readonly args: readonly string[],
    readonly stdout: string,
    readonly stderr: string,
    readonly status: number | null,
    readonly timedOut = false,
  ) {
    super(message);
    this.name = 'ToolError';
  }
}

/** The time limit of `tool`, in seconds (0: none). */
export function toolTimeout(tool: string): number {
  const key = 'BAKE_TOOL_TIMEOUT_' + tool.toUpperCase().replace(/[^A-Z0-9]/g, '_');
  for (const raw of [process.env[key], process.env.BAKE_TOOL_TIMEOUT]) {
    if (raw === undefined || raw === '') continue;
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 0) return n;
    throw new Error(`${raw === process.env[key] ? key : 'BAKE_TOOL_TIMEOUT'}=${raw} is not a number of seconds`);
  }
  return TOOL_TIMEOUTS[tool] ?? DEFAULT_TIMEOUT;
}

/** Runs an external tool (bake-css-lint, hermesc, bake-frame, bake-snap) to completion and returns its
 *  stdout. Every tool call of `bake` goes through here so that none can hang a build:
 *  - stdin is a file (with `input`) or closed, never a pipe whose EOF depends on every copy of its
 *    write end being closed;
 *  - stdout and stderr are drained by node into buffers of `maxBuffer` (overflow is an error, not
 *    a stall);
 *  - the tool is killed after its time limit (toolTimeout) with an error naming the tool, its
 *    arguments and the elapsed time.
 *  The same code runs on macOS, Linux and Windows. */
export function execTool(file: string, args: readonly string[], opts: RunToolOptions = {}): string {
  return execToolBuffer(file, args, opts).toString('utf8');
}

/** execTool, with stdout as bytes (bake snap passes them through). */
export function execToolBuffer(file: string, args: readonly string[], opts: RunToolOptions = {}): Buffer {
  const tool = basename(file)
    .replace(/\.exe$/i, '')
    .replace(/-\d+-\d+$/, ''); // private copies: bake-css-lint-<size>-<mtime>
  const limit = opts.timeoutSec ?? toolTimeout(tool);
  let dir: string | null = null;
  let fd: number | null = null;
  if (opts.input !== undefined) {
    dir = mkdtempSync(join(tmpdir(), 'bake-tool-'));
    const path = join(dir, 'stdin');
    writeFileSync(path, opts.input);
    fd = openSync(path, 'r');
  }
  const t0 = Date.now();
  let r;
  try {
    r = spawnSync(file, [...args], {
      cwd: opts.cwd,
      env: opts.env ?? process.env,
      stdio: [fd ?? 'ignore', opts.stdout ?? 'pipe', opts.stderr ?? 'pipe'],
      maxBuffer: opts.maxBuffer ?? 256 << 20,
      timeout: limit > 0 ? limit * 1000 : undefined,
      killSignal: 'SIGKILL',
      // No windowsHide: on Windows it gives every tool its own hidden console (CREATE_NO_WINDOW),
      // and a dozen parallel builds can then fail to start tools (0xC0000142, desktop heap).
    });
  } finally {
    if (fd !== null) closeSync(fd);
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  const out: Buffer = r.stdout ?? Buffer.alloc(0);
  const stdout = out.toString('utf8');
  const stderr = r.stderr ? r.stderr.toString('utf8') : '';
  const command = [file, ...args].join(' ');
  const fail = (message: string, timedOut = false) =>
    new ToolError(message, tool, args, stdout, stderr, r.status, timedOut);
  const code = (r.error as NodeJS.ErrnoException | undefined)?.code;
  if (code === 'ETIMEDOUT')
    throw fail(
      `${tool} did not finish within ${limit} s (killed after ${elapsed} s): ${command}\n` +
        `(raise the limit with BAKE_TOOL_TIMEOUT_${tool.toUpperCase().replace(/[^A-Z0-9]/g, '_')}=<seconds>, 0 = none)` +
        (stderr ? `\n${stderr}` : ''),
      true,
    );
  if (code === 'ENOBUFS')
    throw fail(`${tool} wrote more than ${opts.maxBuffer ?? 256 << 20} bytes to stdout or stderr: ${command}`);
  if (r.error) throw fail(`${tool} could not run (${r.error.message}): ${command}`);
  if (r.status !== 0)
    throw fail(
      `${tool} ${r.signal ? `was killed by ${r.signal}` : `exited with ${r.status}`} after ${elapsed} s: ${command}` +
        (stderr ? `\n${stderr}` : ''),
    );
  return out;
}
