import { expect, test } from 'e2e';

// The red error overlay on the Windows host (e2e.windows.config.ts, target `windows-errors`, run
// on the PC): the debug standalone exe of examples/windows opens the error fixture
// (native/rust/crates/bake-host-windows/tests/error-fixture/App.tsrx; built by
// `node examples/windows/windows.ts --debug --e2e --error-fixture --no-run`). Taps and keys are
// posted window messages, so they go through the host's wndproc as a user's would: the overlay
// takes them while it is shown. `errors.list()` is `bake inspect errors` (the records and what the
// overlay shows).
// For each of the four ways the fixture fails (timer, unhandled rejection, native module call,
// render): the overlay appears with the right title (kind), message, Hermes stack and source /
// module / code line, `inspect errors` returns the same record, Esc dismisses it and the page
// underneath still works. Then the last good frame stays after the render error, and R reloads:
// the page is back at its first state, the new root has no errors, and it works.

const CASES = [
  {
    button: 'Throw in a timer',
    kind: 'uncaught',
    title: 'Uncaught error',
    message: 'fixture: thrown in a timer',
    source: '__bakeTimer',
  },
  {
    button: 'Reject a promise',
    kind: 'unhandledRejection',
    title: 'Unhandled promise rejection',
    message: 'fixture: rejected with no handler',
    source: 'rejection tracker',
  },
  {
    button: 'Call native wrongly',
    kind: 'native',
    title: 'Native module error',
    message: 'Platform.info: expected no arguments, got 1',
    source: '__bakeTimer',
    module: 'Platform.info',
    code: 'E_ARGUMENT',
  },
  // Last: the Windows sequence ends with it.
  {
    button: 'Throw in render',
    kind: 'render',
    title: 'Render error',
    message: 'fixture: thrown while rendering Boom',
    source: 'onUncaughtError',
  },
] as const;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** `errors.list()` until `ok` holds (8 s: Hermes reports a rejection from a timer). */
async function errorsUntil(errors: any, what: string, ok: (reply: any) => boolean, ms = 8000) {
  const end = Date.now() + ms;
  let reply = await errors.list();
  while (!ok(reply)) {
    if (Date.now() > end)
      throw new Error(
        `${what}: not within ${ms} ms; overlay ${JSON.stringify(reply.overlay)}, ${reply.count} record(s)`,
      );
    await pause(100);
    reply = await errors.list();
  }
  return reply;
}

test(
  'error overlay on Windows: four failures, inspect errors, Esc, R',
  { platforms: ['windows-errors'], timeout: 180000 },
  async ({ app, screen, errors }: any) => {
    await app.open();
    await expect(screen.getByText('Error overlay fixture')).toBeVisible();
    const first = await errors.list();
    expect(first.overlay.shown).toBe(false);
    expect(first.count).toBe(0);
    // The page works: the counter goes to 1 (Reload must bring it back to 0).
    await screen.getByRole('button', 'Count: 0').tap();
    await expect(screen.getByRole('button', 'Count: 1')).toBeVisible();

    for (const [i, c] of CASES.entries()) {
      const before = (await errors.list()).overlay.count;
      await screen.getByRole('button', c.button).tap();
      const reply = await errorsUntil(
        errors,
        `${c.kind}: the overlay appears`,
        (r) => r.overlay.shown && r.overlay.count > before,
      );
      const o = reply.overlay;
      await app.screenshot(`error-${i + 1}-${c.kind}`);
      expect(o.kind).toBe(c.kind);
      expect(o.title).toBe(c.title);
      expect(o.message).toContain(c.message);
      expect(o.stack).toContain(c.message);
      expect(o.stack).toContain('    at ');
      expect(o.meta).toContain(`from ${c.source}`);
      if ('module' in c) expect(o.meta).toContain(`module native.${c.module}`);
      if ('code' in c) expect(o.meta).toContain(`code ${c.code}`);
      expect(o.buttons).toEqual(['Dismiss', 'Reload']);
      // The same record through bake inspect errors.
      const last = reply.errors[reply.errors.length - 1];
      expect({ id: last.id, kind: last.kind, message: last.message, stack: last.stack }).toEqual({
        id: o.id,
        kind: o.kind,
        message: o.message,
        stack: o.stack,
      });
      // A tap under the overlay does not reach the page.
      const count = i === 0 ? 'Count: 1' : 'Count: 2';
      await screen.getByRole('button', count).tap();
      await pause(300);
      await expect(screen.getByRole('button', count)).toBeVisible();
      // Esc dismisses it: the page underneath is back and still works.
      await screen.getByText('Error overlay fixture').press('Escape');
      await errorsUntil(errors, `${c.kind}: Esc hides the overlay`, (r) => !r.overlay.shown, 3000);
      if (i === 0) {
        await screen.getByRole('button', 'Count: 1').tap();
        await expect(screen.getByRole('button', 'Count: 2')).toBeVisible();
      }
    }
    // The failed render committed nothing: the last good frame stays.
    await expect(screen.getByRole('button', 'Count: 2')).toBeVisible();
    await expect(screen.getByText('never rendered')).toHaveCount(0);
    await app.screenshot('error-dismissed');

    // R reloads from the overlay: the bundle again in the same view, a new root with no errors.
    await screen.getByRole('button', 'Throw in a timer').tap();
    await errorsUntil(errors, 'the overlay before Reload', (r) => r.overlay.shown);
    await screen.getByText('Error overlay fixture').press('r');
    await expect(screen.getByRole('button', 'Count: 0')).toBeVisible({ timeout: 10000 });
    const reloaded = await errorsUntil(errors, 'the new root', (r) => !r.overlay.shown, 5000);
    expect(reloaded.count).toBe(0);
    await screen.getByRole('button', 'Count: 0').tap();
    await expect(screen.getByRole('button', 'Count: 1')).toBeVisible();
    await app.screenshot('error-reloaded');
  },
);
