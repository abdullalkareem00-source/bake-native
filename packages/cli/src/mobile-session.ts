import { execTool } from './tool-run.ts';
import type { MobileTarget, MobileSelection } from './mobile-selection.ts';

/** Use an already leased virtual device. The caller owns the session and its lifetime. */
export function sessionLauncher(
  target: MobileTarget,
  session: string,
  options: MobileSelection & { team?: string },
  run = execTool,
) {
  if (!session.trim() || session.startsWith('-')) throw new Error('Provide a valid agent-device session name.');
  if (
    options.device ||
    options.team ||
    [options.udid, options.serial, options.simulator, options.emulator].some((value) => value !== undefined)
  )
    throw new Error('--session selects a virtual device and cannot be combined with local device or signing options.');
  const execute = (...args: string[]) =>
    run('agent-device', [...args, '--platform', target, '--session', session], { timeoutSec: 480 });
  return (artifact: string, appId: string) => {
    // An unknown name would make agent-device fall back to a new local session.
    const result = JSON.parse(
      run('agent-device', ['session', 'list', '--session', session, '--json'], { timeoutSec: 90 }),
    );
    const sessions: { name: string; platform: string }[] = result.data?.sessions ?? [];
    if (!sessions.some((s) => s.platform === target && (s.name === session || s.name.endsWith(':' + session))))
      throw new Error(`No open ${target} agent-device session named ${session}.`);
    execute('install', artifact);
    // iOS can keep the previous build running after replacement. Android
    // stops it on install, so a forced relaunch can fail looking for its PID.
    execute('open', appId, ...(target === 'ios' ? ['--relaunch'] : []), '--no-snapshot', '--timeout', '240000');
  };
}
