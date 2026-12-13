import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from 'e2e';
import { test } from './fixtures.ts';
import { FocusLost, focusedWindow, guardFocus } from './focus.ts';
import { PKG } from '../parity5/android-host.ts';

// Self-test of the Android capture focus guard (focus.ts), as parity5, flicker and first-frame
// use it: the parity5 test host shows a page (the app-starter variant), then the notification
// shade is pulled down over it, which takes focus. A capture then must fail as FocusLost naming
// the window that has focus, and must leave no image; once the shade is up again captures work.
// Needs the parity5 Android build (node tests/e2e/parity5/build.ts --targets android).

const OUT = join(import.meta.dirname, '../.e2e/capture-focus');
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

test(
  'a capture fails, and captures nothing, while another window has focus (Android)',
  { platforms: ['android'] },
  async ({ adb, p5 }: any) => {
    rmSync(OUT, { recursive: true, force: true });
    mkdirSync(OUT, { recursive: true });
    const bundle = await p5.pushBundle('app-starter', { area: 'capture-focus' });
    await p5.ensureTouchMode();
    await p5.stop();
    await p5.start({ bundle, out: 'capture-focus/out', scheme: 'light', hold: false, stay: true });
    const h = await p5.waitFile('capture-focus/out', 'hydrated.json');
    try {
      // The test host has focus: the capture is taken.
      await p5.capture(join(OUT, 'focused.png'), h.page);
      expect(existsSync(join(OUT, 'focused.png')), 'a capture while the test host has focus').toBe(true);

      // The notification shade over the page, fully expanded (`expand-notifications` alone leaves
      // focus on the app on API 34), takes focus: no capture, and the reason names it.
      await adb.shell('cmd statusbar expand-settings');
      let shade = '';
      for (let i = 0; i < 20 && !/NotificationShade/.test(shade); i++) {
        await pause(250);
        shade = await focusedWindow(adb);
      }
      expect(shade, 'the shade has focus').toContain('NotificationShade');
      let error: any;
      try {
        await p5.capture(join(OUT, 'shade.png'), h.page);
      } catch (e) {
        error = e;
      }
      expect(error instanceof FocusLost, `FocusLost, not ${error?.message ?? 'a capture'}`).toBe(true);
      expect(error.message).toContain(shade);
      expect(existsSync(join(OUT, 'shade.png')), 'nothing captured under the shade').toBe(false);
      // first-frame's form (the package only) fails the same way.
      const recording = await guardFocus(adb, { pkg: PKG, waitMs: 500, what: 'recording start' }).then(
        () => null,
        (e) => e,
      );
      expect(recording instanceof FocusLost, 'the package-only guard fails under the shade too').toBe(true);

      // The shade up again: focus is back on the test host and captures work.
      await adb.shell('cmd statusbar collapse');
      await p5.capture(join(OUT, 'after.png'), h.page);
      expect(existsSync(join(OUT, 'after.png')), 'a capture once the shade is up').toBe(true);
    } finally {
      await adb.shell('cmd statusbar collapse').catch(() => {});
      await p5.stop();
      await adb.shell('input keyevent KEYCODE_HOME');
    }
  },
);
