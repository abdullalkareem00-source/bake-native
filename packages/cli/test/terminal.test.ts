import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { CANCEL_SYMBOL, spinner } from '@clack/prompts';
import { test, vi } from 'vitest';
import { answer, commandError, PromptCancelled, reporter } from '../src/terminal.ts';

vi.mock('@clack/prompts', async (load) => ({
  ...(await load<typeof import('@clack/prompts')>()),
  spinner: vi.fn(),
}));

function terminal(tty: boolean, env: NodeJS.ProcessEnv = {}, inputTTY = tty) {
  const out = Object.assign(new PassThrough(), { isTTY: tty }) as unknown as typeof process.stdout;
  const input = Object.assign(new PassThrough(), {
    isTTY: inputTTY,
    isRaw: false,
    setRawMode(value: boolean) {
      this.isRaw = value;
    },
  }) as unknown as typeof process.stdin;
  let output = '';
  out.on('data', (chunk) => (output += chunk));
  return { io: { out, input, env }, read: () => output };
}

test('pipes, CI and dumb terminals keep plain output, JSON suppresses all UI', async () => {
  for (const [tty, env, json] of [
    [false, {}, false],
    [true, { CI: '1' }, false],
    [true, { TERM: 'dumb' }, false],
    [true, {}, true],
  ] as const) {
    const { io, read } = terminal(tty, env);
    const ui = reporter(json, io);
    assert.equal(ui.prompt, false);
    ui.title('title');
    const result = await ui.task('task', async (update) => {
      update('progress');
      return 42;
    });
    ui.line('success', 'styled', 'plain');
    ui.end('done');
    assert.equal(result, 42);
    assert.equal(read(), json ? '' : 'plain\n');
  }
});

test('redirected stdin allows readable output without taking over the input stream', async () => {
  const { io, read } = terminal(true, {}, false);
  const ui = reporter(false, io);
  assert.equal(ui.prompt, false);
  await ui.task('testing', async () => ui.line('step', 'styled', 'plain'));
  assert.match(read(), /styled/);
});

test('spinner releases raw mode for SIGINT and clears itself on success and failure', async () => {
  for (const fail of [true, false]) {
    const { io } = terminal(true);
    const ui = reporter(false, io);
    const calls: string[] = [];
    vi.mocked(spinner).mockReturnValueOnce({
      start(message) {
        calls.push(String(message));
        io.input.setRawMode(true);
      },
      message(message) {
        calls.push(String(message));
      },
      clear() {
        calls.push('clear');
      },
      stop() {},
      cancel() {},
      error() {},
      isCancelled: false,
    });
    const task = ui.task('starting', async (update) => {
      assert.equal(io.input.isRaw, false);
      update('bundling');
      if (fail) throw new Error('failed');
      return 42;
    });
    if (fail) await assert.rejects(task, /failed/);
    else assert.equal(await task, 42);
    assert.deepEqual(calls, ['starting', 'bundling', 'clear']);
  }
});

test('canceling a choice exits 130 and never returns a value to the caller', () => {
  const previous = process.exitCode;
  try {
    assert.deepEqual(answer(['ios']), ['ios']);
    assert.throws(() => answer(CANCEL_SYMBOL), PromptCancelled);
    commandError(new PromptCancelled(), true);
    assert.equal(process.exitCode, 130);
  } finally {
    process.exitCode = previous;
  }
});
