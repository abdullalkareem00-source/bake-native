import { ensureDaemon } from './agent-device-runner.ts';

/** The `--target` names of this `e2e run` (empty: every target). */
export function selectedTargets(argv: string[] = process.argv): string[] {
  const names: string[] = [];
  argv.forEach((a, i) => {
    if (a === '--target' || a === '-t') names.push(...(argv[i + 1] ?? '').split(','));
    else if (a.startsWith('--target=')) names.push(...a.slice('--target='.length).split(','));
  });
  return names.filter(Boolean);
}

/** Only the main process starts a daemon, and only for a selected local mobile target. */
export function needsLocalDaemon(name: string, configured: boolean, argv: string[]) {
  const targets = selectedTargets(argv);
  if (targets.length && !targets.includes(name)) return false;
  if (!argv.some((arg) => arg === 'run' || arg === 'doctor' || arg === 'mcp')) return false;
  return configured || argv.some((arg) => arg === '--device' || arg.startsWith('--device='));
}

// Both local platforms can be selected in one process. Remote SDK clients use their own daemon.
let ready = false;
export function ensureLocalDaemon(name: string, configured: boolean) {
  if (ready || typeof process.send === 'function' || process.env.AGENT_DEVICE_DAEMON_BASE_URL) return;
  if (!needsLocalDaemon(name, configured, process.argv)) return;
  ensureDaemon();
  ready = true;
}
