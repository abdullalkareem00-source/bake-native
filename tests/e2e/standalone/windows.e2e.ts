import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { test } from 'e2e';
import { startProbe, type HostFixture } from '@bake-native/testing/windows-engine';

// Package a generated tabs app with desktop.window.startVisible: false,
// alwaysOnTop: true and desktop.tray: { click: 'toggle' }. Set BAKE_DESKTOP_WINDOWS_EXE
// to the resulting exe, then run the windows-standalone target in e2e.windows.config.ts.
const probePath =
  process.env.BAKE_DESKTOP_WINDOWS_PROBE ??
  fileURLToPath(new URL('../../../examples/windows/dist/BakeNative/bakenative-win-probe.exe', import.meta.url));

test(
  'the packaged standalone window becomes topmost when shown from the tray',
  {
    platforms: ['windows-standalone'],
    video: 'off',
  },
  async ({ host }: { host: HostFixture }) => {
    const probe = startProbe(probePath);
    try {
      const query = { pid: await host.pid(), includeHidden: true };
      let window = await probe.call('window', query);
      assert.equal(window.visible, false, 'the standalone window is hidden at startup');
      // The HWND exists before the shell is attached. Retry activation until it processes it.
      const deadline = Date.now() + 2000;
      while (!window.visible && Date.now() < deadline) {
        await probe.call('tray-select', query);
        await delay(50);
        window = await probe.call('window', query);
      }
      assert.equal(window.visible, true, 'primary tray activation shows the window');
      assert.equal(window.topmost, true, 'the shown standalone window has WS_EX_TOPMOST');
    } finally {
      probe.close();
    }
  },
);
