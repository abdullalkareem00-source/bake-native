import { type CANCEL_SYMBOL, cancel, intro, isCancel, log, outro, spinner } from '@clack/prompts';
import { styleText } from 'node:util';

export function interactiveTerminal(output: NodeJS.WriteStream, env = process.env) {
  return Boolean(output.isTTY && env.TERM !== 'dumb' && (!env.CI || env.CI === 'false' || env.CI === '0'));
}

// The compiler formats its own diagnostics. Use the same policy as the CLI.
export function terminalColor(output: NodeJS.WriteStream) {
  return interactiveTerminal(output) && styleText('green', 'x', { stream: output }) !== 'x';
}

export class PromptCancelled extends Error {
  constructor() {
    super('Cancelled.');
  }
}

export function answer<T>(value: T | typeof CANCEL_SYMBOL): T {
  if (isCancel(value)) throw new PromptCancelled();
  return value;
}

export function commandError(error: unknown, json = false) {
  const rich = !json && interactiveTerminal(process.stderr);
  const message = error instanceof Error ? error.message : String(error);
  if (error instanceof PromptCancelled) {
    if (rich) cancel(message, { output: process.stderr });
    process.exitCode = 130;
  } else {
    if (rich) log.error(message, { output: process.stderr, withGuide: false });
    else console.error(message);
    process.exitCode = 2;
  }
}

type Level = 'info' | 'step' | 'success' | 'warn' | 'error';

// Both binaries bundle this module. Machine-readable results stay with their command,
// which owns the JSON schema and whether it emits one object or a stream of events.
export function reporter(json = false, io = { out: process.stdout, input: process.stdin, env: process.env }) {
  const rich = !json && interactiveTerminal(io.out, io.env);
  const prompt = rich && Boolean(io.input.isTTY);
  const started = performance.now();
  function line(level: Level, message: string, plain = message, output: NodeJS.WriteStream = io.out) {
    if (json) return;
    if (rich && output.isTTY) log[level](message, { output, spacing: 0 });
    else output.write(plain + '\n');
  }
  return {
    rich,
    prompt,
    line,
    title(name: string, detail = '') {
      if (rich)
        intro(styleText(['bold', 'cyan'], name, { stream: io.out }) + (detail ? '  ' + detail : ''), {
          output: io.out,
        });
    },
    end(message: string, ok = true) {
      if (!rich) return;
      const elapsed = ((performance.now() - started) / 1000).toFixed(2);
      const label = styleText(ok ? 'green' : 'red', message, { stream: io.out });
      outro(label + styleText('dim', ' · ' + elapsed + 's', { stream: io.out }), { output: io.out });
    },
    async task<T>(message: string, run: (update: (message: string) => void) => Promise<T>): Promise<T> {
      // Clack takes over stdin while spinning. Never consume a piped input stream.
      if (!prompt) return run(() => {});
      const progress = spinner({
        output: io.out,
        indicator: 'timer',
        withGuide: false,
        onCancel: () => process.exit(130),
      });
      const wasRaw = io.input.isRaw;
      progress.start(message);
      try {
        // Clack's raw key handler exits 0 on Ctrl+C. Let the terminal signal the
        // foreground process group instead, including any active native build.
        if (!wasRaw && io.input.isRaw) io.input.setRawMode(false);
        return await run(progress.message);
      } finally {
        progress.clear();
      }
    },
  };
}

export type Reporter = ReturnType<typeof reporter>;
