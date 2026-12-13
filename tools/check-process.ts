// How tools/check.ts runs its steps and keeps the Rust tools it builds, on every host.
//   node --test tools/check-process.test.ts   (the deps stage of pnpm check)
import { spawnSync } from 'node:child_process';
import { basename, join } from 'node:path';

/** Where a tool cargo built is copied: its own file name in `dir`, so `bake-css-lint.exe` stays
 *  `bake-css-lint.exe` on Windows (without the suffix Windows does not run it). */
export function toolCopyPath(dir, executable) {
  return join(dir, basename(executable));
}

/** Whether `nice` runs here. Git for Windows has it in `usr\bin`, which is often not on PATH; macOS
 *  and Linux have it in /usr/bin. */
export function niceAvailable(run: (...args: any[]) => any = spawnSync) {
  const r = run('nice', ['-n', '0', process.execPath, '-e', ''], { stdio: 'ignore' });
  return !r.error && r.status === 0;
}

/** `pnpm` as `node <pnpm's own script>` when `pnpm check` started this (npm_execpath): on Windows
 *  `pnpm` is a `pnpm.cmd` shim that Node does not spawn without a shell. */
export function resolveCommand(cmd, args, where: Record<string, any> = {}) {
  // An explicit `npmExecPath: undefined` means "not started by pnpm", whatever this process's env says.
  const { execPath = process.execPath } = where;
  const npmExecPath = 'npmExecPath' in where ? where.npmExecPath : process.env.npm_execpath;
  if (cmd !== 'pnpm' || !npmExecPath || !/^pnpm/i.test(basename(npmExecPath.replaceAll('\\', '/')))) return [cmd, args];
  // pnpm.cjs / pnpm.mjs (npm, corepack), or the standalone pnpm.exe.
  if (/\.[cm]?js$/i.test(npmExecPath)) return [execPath, [npmExecPath, ...args]];
  if (/\.exe$/i.test(npmExecPath)) return [npmExecPath, args];
  return [cmd, args];
}

/** The command line of a step: under `nice -n <niceness>` when `nice` is available, else as is. */
export function niceCommand(cmd, args, { niceness, nice, ...where }) {
  const [c, a] = resolveCommand(cmd, args, where);
  return nice ? ['nice', ['-n', String(niceness), c, ...a]] : [c, a];
}

/** The note printed once when steps run at normal priority. */
export function noNiceNote(platform = process.platform) {
  return platform === 'win32'
    ? "nice not found: steps run at normal priority. Add Git for Windows' usr\\bin (C:\\Program Files\\Git\\usr\\bin) to PATH to lower their priority."
    : 'nice not found: steps run at normal priority.';
}
