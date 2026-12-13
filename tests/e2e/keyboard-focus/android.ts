// The keyboard-focus driver on Android (driver.ts): the fixture bundle in the parity5 test host
// (native/android/bakenative-demo `Parity5Activity`, debug APK) on the device of the run
// (E2E_ANDROID_SERIAL), driven through adb at device pixels:
//   keyboard   `dumpsys input_method` mInputShown
//   screen     `uiautomator dump` (text, hint and content-desc of every node)
//   input      `input tap` / `input text` / `input keyevent`
// Build first:
//   node packages/cli/dist/bake.js build --root tests/keyboard-focus --target android
//   node tests/e2e/parity5/build.ts --targets android      (the test host's APK)
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createAdb } from '@bake-native/testing/adb';
import { PKG, parity5Host } from '../parity5/android-host.ts';
import { repo } from '../parity5/variants.ts';
import type { KeyboardFocusDriver } from './driver';

const BUNDLE = join(repo, 'tests/keyboard-focus/dist/android');
const FONT = join(repo, 'tests/e2e/parity5/fonts/BakeParitySans-Regular.ttf');
const AREA = 'keyboard-focus';
const OUT = `${AREA}/out`;

const unescape = (s: string) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

export async function androidDriver(): Promise<KeyboardFocusDriver> {
  if (!existsSync(join(BUNDLE, 'app.hbc')))
    throw new Error(`${BUNDLE} missing: bake build --root tests/keyboard-focus --target android`);
  const adb = createAdb({
    serial: process.env.E2E_ANDROID_SERIAL || process.env.BAKE_PC_ANDROID_SERIAL,
    server: process.env.E2E_ADB_SERVER_SOCKET || undefined,
  });
  const p5 = parity5Host(adb);
  console.log(`[keyboard-focus android] ${await p5.install()}`);
  // The bundle and the test face (the test host registers every bundle `fonts/` file).
  const tmp = `/data/local/tmp/${AREA}`;
  await adb.shell(`rm -rf ${tmp} && mkdir -p ${tmp}/app/fonts`);
  await adb.push(join(BUNDLE, 'app.hbc'), `${tmp}/app/`);
  for (const f of ['app.css', 'manifest.json'])
    if (existsSync(join(BUNDLE, f))) await adb.push(join(BUNDLE, f), `${tmp}/app/`);
  await adb.push(FONT, `${tmp}/app/fonts/`);
  await adb.shell(`chmod -R a+rX ${tmp}`);
  await adb.runAs(
    PKG,
    `rm -rf files/${AREA} && mkdir -p files/${AREA}/bundles && cp -r ${tmp}/app files/${AREA}/bundles/app`,
  );

  const screen = async () => {
    await adb.shell('uiautomator dump /sdcard/keyboard-focus.xml >/dev/null');
    return adb.shell('cat /sdcard/keyboard-focus.xml');
  };
  return {
    async open() {
      await p5.stop();
      await adb.shell('input keyevent KEYCODE_HOME');
      await p5.start({ bundle: `${AREA}/bundles/app`, out: OUT, scheme: 'light', hold: false, stay: true });
      await p5.waitFile(OUT, 'hydrated.json');
    },
    async tap(label) {
      const xml = await screen();
      const esc = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const m = xml.match(
        new RegExp(`<node[^>]*(?:text|hint|content-desc)="${esc}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`),
      );
      if (!m) throw new Error(`no "${label}" on screen`);
      await adb.shell(`input tap ${(+m[1] + +m[3]) >> 1} ${(+m[2] + +m[4]) >> 1}`);
    },
    async type(text) {
      await adb.shell(`input text ${JSON.stringify(text)}`);
    },
    async enter() {
      await adb.shell('input keyevent KEYCODE_ENTER');
    },
    async keyboardShown() {
      return /mInputShown=true/.test(await adb.shell('dumpsys input_method | grep -m1 mInputShown || true'));
    },
    async texts() {
      const xml = await screen();
      return [...xml.matchAll(/\b(?:text|hint|content-desc)="([^"]+)"/g)].map((m) => unescape(m[1]));
    },
    async close() {
      await p5.stop();
      await adb.shell('input keyevent KEYCODE_HOME');
    },
  };
}
