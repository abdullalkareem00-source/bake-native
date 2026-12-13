import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Device, test } from '@e2e-dev/mobile';
import { createAdb } from '@bake-native/testing/adb';
import { BUNDLES } from '@bake-native/testing/targets';
import { expect } from 'e2e';
import { PNG } from 'pngjs';
import { CATALOG, PKG, apk } from '../android-brownfield/host.ts';
import { iosDevice } from '../ios-target';

// examples/react-shadcn (shadcn/ui Card, Button and Dialog as the shadcn CLI wrote them) as the
// shadcn/ui row of the brownfield catalog app's React tab (e2e.react-shadcn-native.config.ts):
// - the card is in the first frame, drawn from the bundle's frame.baked before Hermes starts, and
//   adopting it creates no view;
// - the dialog opens over the page as a modal dialog named by its title, with the focus inside;
// - a press on the dimmer, the platform's close request (iOS: the accessibility escape; Android:
//   Escape and Back) and the confirmation each close it and return the focus to the trigger; only
//   the confirmation changes the setting.
// What assistive technology is given is read from the host: on iOS the core's semantic tree and
// the UIKit elements made from it (the app's `com.bakenative.e2e.a11y` hook), on Android
// `uiautomator dump` (the view's AccessibilityNodeProvider).
//   ios      examples/ios-brownfield (Debug) on E2E_IOS_DEVICE
//   android  examples/android-brownfield (Release, built here by make.ts unless
//            BAKE_BROWNFIELD_SKIP_BUILD=1) on E2E_ANDROID_SERIAL
// Artifacts: the run's screenshots (iOS), .e2e/react-shadcn/android/*.png (Android).

/** The row in the React tab (`<renderer>/<name>`, as both hosts' test launches take it), and the
 *  name the hosts' logs give its screen. */
const SCREEN = 'react/react-shadcn';
const NAME = 'react-shadcn';
const TRIGGER = 'Edit summary';
const TITLE = 'Pause weekly summary?';
const DESCRIPTION = 'Change when we send you an account summary.';
const here = dirname(fileURLToPath(import.meta.url));

/** What assistive technology is given for the screen. */
interface Semantics {
  /** Every accessible name, in document order. */
  names: string[];
  /** The focused element's name. */
  focused: string | null;
  /** The open dialog: its name, its description and `aria-modal` where the host reports them, and
   *  whether the platform's own tree has a group named by the dialog's title. */
  dialog: { name: string; description: string | null; modal: boolean | null; inPlatformTree: boolean } | null;
}

/** One host app showing the screen. */
interface Host {
  /** The screen in a new process, its first commit adopted. */
  open(): Promise<void>;
  /** Presses the element with this accessible name. */
  press(name: string): Promise<void>;
  /** The centre of the element with this accessible name, for `pressAt`. */
  centerOf(name: string): Promise<{ x: number; y: number }>;
  pressAt(point: { x: number; y: number }): Promise<void>;
  /** The platform's close request for a modal dialog. */
  close(how: 'escape' | 'back'): Promise<void>;
  /** The semantics once `ready` holds; after 15 s, the last ones read (`settled`: false). */
  semantics(ready: (s: Semantics) => boolean): Promise<Semantics & { settled: boolean }>;
  screenshot(name: string): Promise<void>;
}

async function poll<T>(read: () => Promise<T> | T, ready: (value: T) => boolean, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (ready(value)) return { value, settled: true };
    if (Date.now() >= deadline) return { value, settled: false };
    await new Promise((r) => setTimeout(r, 150));
  }
}

/** Waits for a state the next step needs. */
async function reach(host: Host, ready: (s: Semantics) => boolean, what: string): Promise<Semantics> {
  const s = await host.semantics(ready);
  if (!s.settled)
    throw new Error(
      `${what}: not reached. Focused: ${s.focused}; dialog: ${JSON.stringify(s.dialog)}; names: ${s.names.join(' | ')}`,
    );
  return s;
}

const dialogOpen = (s: Semantics) => s.dialog !== null && s.focused === 'Cancel';
const dialogClosed = (s: Semantics) => s.dialog === null && s.focused === TRIGGER;

async function openDialog(host: Host): Promise<Semantics> {
  await host.open();
  await host.press(TRIGGER);
  return reach(host, dialogOpen, 'the dialog open with the focus on its first button');
}

// ---- iOS: examples/ios-brownfield through agent-device, and the app's e2e hooks ---------------

function simctl(...args: string[]) {
  return execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8' }).trim();
}

function iosFiles() {
  const udid = iosDevice();
  const documents = join(simctl('get_app_container', udid, BUNDLES.iosBrownfield, 'data'), 'Documents');
  const json = (file: string) => {
    try {
      return JSON.parse(readFileSync(join(documents, file), 'utf8'));
    } catch {
      return null;
    }
  };
  return {
    udid,
    /** The app's state file (examples/ios-brownfield OctaneScreens.swift, `E2E.State`). */
    state: () => json('bake-e2e.json'),
    clearState: () => rmSync(join(documents, 'bake-e2e.json'), { force: true }),
    /** A new dump of the core's semantic tree and the UIKit accessibility elements. */
    async a11y() {
      const file = join(documents, 'bake-e2e-a11y.json');
      rmSync(file, { force: true });
      simctl('spawn', udid, 'notifyutil', '-p', 'com.bakenative.e2e.a11y');
      return (
        await poll(
          () => (existsSync(file) ? json('bake-e2e-a11y.json') : null),
          (d) => d !== null,
          5000,
        )
      ).value;
    },
  };
}

function iosSemantics(dump: any): Semantics {
  const s: Semantics = { names: [], focused: null, dialog: null };
  const core = typeof dump?.core === 'string' ? JSON.parse(dump.core) : dump?.core;
  (function walk(n: any) {
    if (!n) return;
    if (n.name) s.names.push(n.name);
    if (n.states?.focused) s.focused = n.name ?? '';
    if (n.role === 'dialog') {
      // The UIKit side: an accessibility container labelled by the title, next to the page's.
      const inPlatformTree = (dump.host ?? []).some((e: any) => e.kind === 'container' && e.label === n.name);
      s.dialog = {
        name: n.name ?? '',
        description: n.description ?? null,
        modal: n.states?.modal === true,
        inPlatformTree,
      };
    }
    for (const c of n.children ?? []) walk(c);
  })(core?.root);
  return s;
}

function iosHost({ device, screen, app }: { device: Device; screen: any; app: any }): Host {
  const files = iosFiles();
  return {
    async open() {
      files.clearState();
      await device.openApp(BUNDLES.iosBrownfield, {
        relaunch: true,
        launchArguments: ['-BakeE2EOpen', SCREEN, '-BakeE2ESource', 'v4', '-BakeHydration', 'load'],
      });
      const adopted = await poll(files.state, (state) => state?.phase === 'adopted');
      if (!adopted.settled) throw new Error(`the screen was not adopted: ${JSON.stringify(adopted.value)}`);
    },
    press: (name) => screen.getByText(name, { exact: true }).tap(),
    async centerOf(name) {
      const box = await screen.getByText(name, { exact: true }).boundingBox();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    },
    pressAt: (point) => screen.tapAt(point),
    async close(how) {
      if (how !== 'escape') throw new Error('iOS has no Back');
      // VoiceOver's two-finger scrub, which UIKit delivers as accessibilityPerformEscape.
      simctl('spawn', files.udid, 'notifyutil', '-p', 'com.bakenative.e2e.escape');
    },
    async semantics(ready) {
      const r = await poll(async () => iosSemantics(await files.a11y()), ready);
      return { ...r.value, settled: r.settled };
    },
    async screenshot(name) {
      await app.screenshot(name);
    },
  };
}

// ---- Android: examples/android-brownfield through adb, as tests/e2e/android-brownfield ---------

let adbClient: ReturnType<typeof createAdb> | undefined;
/** The Release APK installed, once per worker. */
let installed: Promise<void> | undefined;

function androidAdb() {
  const serial = process.env.E2E_ANDROID_SERIAL || process.env.BAKE_PC_ANDROID_SERIAL;
  if (!serial) throw new Error('Set E2E_ANDROID_SERIAL to the device with the brownfield app');
  return (adbClient ??= createAdb({ serial, server: process.env.E2E_ADB_SERVER_SOCKET || undefined }));
}

interface AndroidNode {
  class: string;
  name: string;
  focused: boolean;
  center: { x: number; y: number };
  children: AndroidNode[];
}

/** `uiautomator dump` XML as a tree of the app's nodes. */
function androidNodes(xml: string): AndroidNode[] {
  const root: AndroidNode = { class: '', name: '', focused: false, center: { x: 0, y: 0 }, children: [] };
  const stack = [root];
  const unescape = (v: string) =>
    v
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
  for (const m of xml.matchAll(/<node\b([^>]*?)(\/?)>|<\/node>/g)) {
    if (m[0] === '</node>') {
      stack.pop();
      continue;
    }
    const a: Record<string, string> = {};
    for (const [, key, value] of m[1].matchAll(/([\w-]+)="([^"]*)"/g)) a[key] = unescape(value);
    const [x1, y1, x2, y2] = (a.bounds?.match(/-?\d+/g) ?? ['0', '0', '0', '0']).map(Number);
    const node: AndroidNode = {
      class: a.class ?? '',
      name: (a['content-desc'] || a.text || '').trim(),
      focused: a.focused === 'true',
      center: { x: (x1 + x2) >> 1, y: (y1 + y2) >> 1 },
      children: [],
    };
    stack.at(-1)!.children.push(node);
    if (m[2] !== '/') stack.push(node);
  }
  return root.children;
}

function androidSemantics(nodes: AndroidNode[]): Semantics {
  const s: Semantics = { names: [], focused: null, dialog: null };
  const within = (n: AndroidNode): AndroidNode[] => n.children.flatMap((c) => [c, ...within(c)]);
  (function walk(list: AndroidNode[]) {
    for (const n of list) {
      if (n.name) s.names.push(n.name);
      if (n.focused && n.name) s.focused = n.name;
      // The dialog: a group named as the heading inside it (`aria-labelledby` its title). The dump
      // carries neither the description nor the pane title.
      if (
        n.name &&
        n.class.endsWith('ViewGroup') &&
        within(n).some((c) => c.class.endsWith('TextView') && c.name === n.name)
      ) {
        s.dialog = { name: n.name, description: null, modal: null, inPlatformTree: true };
      }
      walk(n.children);
    }
  })(nodes);
  return s;
}

/** A new process of the app with its catalog in front (`extras`: the catalog's test launch extras). */
async function androidCatalog(adb: ReturnType<typeof createAdb>, extras = '') {
  await (installed ??= adb.install(apk()));
  await adb.shell('input keyevent KEYCODE_WAKEUP');
  await adb.shell(`am force-stop ${PKG}`);
  await adb.shell(`am start -n ${CATALOG} -e BakeE2ENoTransitions 1 ${extras}`);
  const up = await poll(
    () => adb.shell('dumpsys activity activities'),
    (out) => /topResumedActivity=[^\n]*CatalogActivity/.test(out),
    30000,
  );
  if (!up.settled) throw new Error('the catalog did not come to the front');
  await adb.raw(['logcat', '-c']);
}

/** The app's report of an open (OpenProbe, tag BrownfieldOpen): `open react-shadcn: <step> +12.3 ms`. */
const opened = (step: string) => `open ${NAME}: ${step}`;

function androidHost(): Host {
  const adb = androidAdb();
  const dump = async () => {
    await adb.shell('uiautomator dump /sdcard/bake-react-shadcn.xml');
    return androidNodes(await adb.shell('cat /sdcard/bake-react-shadcn.xml'));
  };
  const find = (nodes: AndroidNode[], name: string): AndroidNode | undefined => {
    // The innermost node with the name: the title names its heading and the dialog around it.
    for (const n of nodes) {
      const hit = find(n.children, name) ?? (n.name === name ? n : undefined);
      if (hit) return hit;
    }
    return undefined;
  };
  const front = async () =>
    (await adb.shell('dumpsys activity activities')).match(/topResumedActivity=.*?\s(\S+)\//)?.[1];
  const tap = async ({ x, y }: { x: number; y: number }) => {
    const top = await front();
    if (top !== PKG) throw new Error(`${PKG} is not in front (${top}): not tapping`);
    await adb.shell(`input tap ${x} ${y}`);
  };
  const centerOf = async (name: string) => {
    const r = await poll(
      async () => find(await dump(), name),
      (n) => n !== undefined,
    );
    if (!r.value) throw new Error(`no element named "${name}" on screen`);
    return r.value.center;
  };
  return {
    async open() {
      await androidCatalog(adb);
      await adb.shell(`am start -n ${CATALOG} --es open ${SCREEN}`);
      const logs = async () => (await adb.raw(['logcat', '-d', '-s', 'BrownfieldOpen:I'])).toString('utf8');
      const adopted = await poll(logs, (log) => log.includes(opened('phase adopted (')), 30000);
      if (!adopted.settled) throw new Error(`the screen was not adopted:\n${adopted.value}`);
    },
    press: async (name) => tap(await centerOf(name)),
    centerOf,
    pressAt: tap,
    async close(how) {
      await adb.shell(`input keyevent ${how === 'back' ? 'KEYCODE_BACK' : 'KEYCODE_ESCAPE'}`);
    },
    async semantics(ready) {
      const r = await poll(async () => androidSemantics(await dump()), ready);
      return { ...r.value, settled: r.settled };
    },
    async screenshot(name) {
      const dir = join(here, '../.e2e/react-shadcn/android');
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, `${name}.png`), await adb.screencap());
    },
  };
}

// ---- The behaviors, the same on both hosts ----------------------------------------------------

const ios = { platforms: ['ios'] } as const;
const android = { platforms: ['android'], timeout: 600000, video: 'off' } as const;

async function modalDialog(host: Host) {
  const open = await openDialog(host);
  await host.screenshot('dialog-open');
  return open;
}

async function dimmer(host: Host) {
  await host.open();
  // A point of the page that is under the dimmer while the dialog is open, with nothing to press
  // under it: the press closes the dialog only if the dimmer over the page takes it.
  const heading = await host.centerOf('Notifications');
  await host.press(TRIGGER);
  await reach(host, dialogOpen, 'the dialog open with the focus on its first button');
  await host.pressAt(heading);
  return host.semantics(dialogClosed);
}

async function closeRequest(host: Host, how: 'escape' | 'back') {
  await openDialog(host);
  await host.close(how);
  return host.semantics(dialogClosed);
}

async function confirmation(host: Host) {
  await openDialog(host);
  await host.press('Pause summary');
  const closed = await host.semantics((s) => dialogClosed(s) && s.names.includes('Paused'));
  await host.screenshot('setting-paused');
  return closed;
}

function expectClosedUnchanged(closed: Semantics) {
  expect(closed.dialog).toBeNull();
  expect(closed.focused).toBe(TRIGGER);
  expect(closed.names).toContain('Enabled');
  expect(closed.names).not.toContain('Paused');
}

function meanBandLuminance(png: PNG, yStartPx: number, yEndPx: number): number {
  const y0 = Math.max(0, Math.min(png.height - 1, Math.round(yStartPx)));
  const y1 = Math.max(y0 + 1, Math.min(png.height, Math.round(yEndPx)));
  let sum = 0;
  let count = 0;
  for (let y = y0; y < y1; y += 2) {
    for (let x = 0; x < png.width; x += 2) {
      const i = (y * png.width + x) * 4;
      sum += 0.299 * png.data[i] + 0.587 * png.data[i + 1] + 0.114 * png.data[i + 2];
      count++;
    }
  }
  return count > 0 ? sum / count : 0;
}

test.describe('React shadcn settings in the brownfield host', () => {
  test(
    'iOS shows the baked card before Hermes starts and adopts it without creating a view',
    ios,
    async ({ device, screen, app }) => {
      const files = iosFiles();
      files.clearState();
      // -BakeHydration manual: Hermes does not start until the test posts com.bakenative.hydrate.
      await device.openApp(BUNDLES.iosBrownfield, {
        relaunch: true,
        launchArguments: ['-BakeE2EOpen', SCREEN, '-BakeE2ESource', 'v4', '-BakeHydration', 'manual'],
      });
      await screen.getByText('Notifications').waitFor();
      await screen.getByText(TRIGGER).waitFor();
      const beforeHermes = files.state();
      await app.screenshot('card-before-hermes');
      simctl('spawn', files.udid, 'notifyutil', '-p', 'com.bakenative.hydrate');
      const adopted = await poll(files.state, (state) => state?.phase === 'adopted');

      // The baked first screen the build wrote (manifest.json's frame; app.baked was the v1 name).
      expect(beforeHermes).toMatchObject({ phase: 'frame', bundleFrame: 'frame.baked' });
      expect(adopted.value).toMatchObject({ phase: 'adopted', viewsCreatedOnAdopt: 0, firstCommitShift: 0 });
      await expect(screen.getByText('Notifications')).toBeVisible();
    },
  );

  test(
    'iOS: the open dialog is a modal dialog named by its title, with the focus inside',
    ios,
    async ({ device, screen, app }) => {
      const open = await modalDialog(iosHost({ device, screen, app }));

      expect(open.dialog).toEqual({ name: TITLE, description: DESCRIPTION, modal: true, inPlatformTree: true });
      expect(open.focused).toBe('Cancel');
    },
  );

  test(
    'iOS: the Edit summary dialog is centered in the viewport and dims the native header bar',
    ios,
    async ({ device, screen, app }) => {
      await device.setAppearance('light');
      const host = iosHost({ device, screen, app });
      await host.open();
      const viewport = await device.viewport();
      const headingBox = await screen.getByText('shadcn/ui', { exact: true }).last().boundingBox();
      const contentTop = Math.max(0, headingBox.y - 48);
      const beforePng = PNG.sync.read(readFileSync(await app.screenshot('edit-summary-before')));
      const scale = beforePng.width / viewport.width;
      const topBandEndPx = Math.max(12, Math.round(Math.min(contentTop > 8 ? contentTop - 2 : 64, 88) * scale));
      const topLumBefore = meanBandLuminance(beforePng, Math.round(2 * scale), topBandEndPx);

      await host.press(TRIGGER);
      await expect(screen.getByText(TITLE, { exact: true })).toBeVisible();
      await expect(screen.getByText('Cancel', { exact: true })).toBeVisible();
      await new Promise((r) => setTimeout(r, 400));

      const dialogBox = await screen.getByTestId(/^radix-/).first().boundingBox();
      const cardCenterX = dialogBox.x + dialogBox.width / 2;
      const cardCenterY = dialogBox.y + dialogBox.height / 2;
      const contentCenterX = viewport.width / 2;
      const contentCenterY = contentTop + (viewport.height - contentTop) / 2;

      expect(Math.abs(cardCenterX - contentCenterX)).toBeLessThanOrEqual(8);
      expect(Math.abs(cardCenterY - contentCenterY)).toBeLessThanOrEqual(40);

      const openPng = PNG.sync.read(readFileSync(await app.screenshot('edit-summary-open')));
      const topLumOpen = meanBandLuminance(openPng, Math.round(2 * scale), topBandEndPx);
      expect(topLumOpen).toBeLessThan(topLumBefore - 6);
    },
  );

  test('iOS: a press on the dimmer closes the dialog and keeps the setting', ios, async ({ device, screen, app }) => {
    const closed = await dimmer(iosHost({ device, screen, app }));

    expectClosedUnchanged(closed);
  });

  test(
    'iOS: the accessibility escape closes the dialog and keeps the setting',
    ios,
    async ({ device, screen, app }) => {
      const closed = await closeRequest(iosHost({ device, screen, app }), 'escape');

      expectClosedUnchanged(closed);
    },
  );

  test(
    'iOS: the confirmation pauses the setting and returns the focus to the trigger',
    ios,
    async ({ device, screen, app }) => {
      const closed = await confirmation(iosHost({ device, screen, app }));

      expect(closed.dialog).toBeNull();
      expect(closed.focused).toBe(TRIGGER);
      expect(closed.names).toContain('Paused');
      expect(closed.names).not.toContain('Enabled');
    },
  );

  test(
    'Android shows the baked card in its first frame, before Hermes starts, and adopts it without creating a view',
    android,
    async () => {
      const adb = androidAdb();
      // A first open: no frame cached on the device, so the first frame is the bundle's app.baked.
      await androidCatalog(adb, '--ez clearFrames true');
      await adb.shell(`am start -n ${CATALOG} --es open ${SCREEN} --ez probeFrames true`);
      const logcat = async () => (await adb.raw(['logcat', '-d', '-v', 'threadtime'])).toString('utf8').split(/\r?\n/);
      const line = (all: string[], text: string) => all.find((l) => l.includes(text)) ?? '';
      // FrameProbe (tag BrownfieldFrames) reports the window's first frames by their pixels,
      // OpenProbe the open as the app saw it; the adoption follows Hermes.
      const lines = (
        await poll(
          logcat,
          (all) =>
            [`frames ${NAME}: `, opened('content +'), opened('phase adopted (')].every((text) => line(all, text)),
          30000,
        )
      ).value;
      await androidHost().screenshot('card-adopted');

      const firstFrame = lines.findIndex((l) => /BakeNative\s*: first frame committed/.test(l));
      const hermes = lines.findIndex((l) => /BakeNative\s*: hermes: creating VM/.test(l));
      expect(line(lines, `frames ${NAME}: `)).toMatch(/: [1-9]\d* copied, blank 0, first non-blank #1\b/);
      expect(line(lines, opened('content +'))).toMatch(/blank frames 0, draws \d+, phases\s+frame\+/);
      expect(firstFrame).toBeGreaterThanOrEqual(0);
      expect(hermes).toBeGreaterThan(firstFrame);
      expect(line(lines, opened('phase adopted ('))).toMatch(/phase adopted \(matched [1-9]\d*, views 0\)/);
    },
  );

  test(
    'Android: the Edit summary dialog is centered in the viewport and dims the native header bar',
    android,
    async ({ device, screen, app }) => {
      await device.openApp(BUNDLES.androidBrownfield, {
        relaunch: true,
        launchArguments: ['-e', 'BakeE2ENoTransitions', '1', '--es', 'open', SCREEN],
      });
      await expect(screen.getByRole('heading', 'shadcn/ui')).toBeVisible();
      await expect(screen.getByRole('button', TRIGGER)).toBeVisible();

      const viewport = await device.viewport();
      const headingBox = await screen.getByRole('heading', 'shadcn/ui').boundingBox();
      const beforePng = PNG.sync.read(readFileSync(await app.screenshot('android-edit-summary-before')));
      const scale = beforePng.width / viewport.width;
      const dpScale = beforePng.width / 384;
      const contentTop = Math.max(0, headingBox.y - Math.round(28 * (dpScale / scale)));
      // Sample the native header bar band (below the status bar, above the BakeNative content).
      const headerBandStartPx = Math.round(Math.min(contentTop * scale * 0.4, 40 * dpScale));
      const headerBandEndPx = Math.max(
        headerBandStartPx + 12,
        Math.round(Math.min(contentTop > 8 ? (contentTop - 4) * scale : 88 * dpScale, 96 * dpScale)),
      );
      const topLumBefore = meanBandLuminance(beforePng, headerBandStartPx, headerBandEndPx);

      await screen.getByRole('button', TRIGGER).tap();
      await expect(screen.getByText(TITLE, { exact: true })).toBeVisible();
      await expect(screen.getByRole('button', 'Cancel')).toBeVisible();

      const boxes = await Promise.all([
        screen.getByText(TITLE, { exact: true }).boundingBox(),
        screen.getByText(DESCRIPTION, { exact: true }).boundingBox(),
        screen.getByRole('button', 'Cancel').boundingBox(),
        screen.getByRole('button', 'Pause summary').boundingBox(),
      ]);
      const minX = Math.min(...boxes.map((b) => b.x));
      const maxX = Math.max(...boxes.map((b) => b.x + b.width));
      const minY = Math.min(...boxes.map((b) => b.y));
      const maxY = Math.max(...boxes.map((b) => b.y + b.height));
      const cardCenterX = (minX + maxX) / 2;
      const cardCenterY = (minY + maxY) / 2;
      const contentCenterX = viewport.width / 2;
      const contentCenterY = contentTop + (viewport.height - contentTop) / 2;
      const coordScale = viewport.width / 384;

      expect(Math.abs(cardCenterX - contentCenterX)).toBeLessThanOrEqual(Math.round(12 * coordScale));
      expect(Math.abs(cardCenterY - contentCenterY)).toBeLessThanOrEqual(Math.round(48 * coordScale));

      const openPng = PNG.sync.read(readFileSync(await app.screenshot('android-edit-summary-open')));
      const topLumOpen = meanBandLuminance(openPng, headerBandStartPx, headerBandEndPx);
      expect(topLumOpen).toBeLessThan(topLumBefore - 6);
    },
  );

  test('Android: the open dialog is a group named by its title, with the focus inside', android, async () => {
    const open = await modalDialog(androidHost());

    expect(open.dialog).toMatchObject({ name: TITLE, inPlatformTree: true });
    expect(open.focused).toBe('Cancel');
  });

  test('Android: a press on the dimmer closes the dialog and keeps the setting', android, async () => {
    const closed = await dimmer(androidHost());

    expectClosedUnchanged(closed);
  });

  test('Android: Escape closes the dialog and keeps the setting', android, async () => {
    const closed = await closeRequest(androidHost(), 'escape');

    expectClosedUnchanged(closed);
  });

  test('Android: Back closes the dialog, not the screen', android, async () => {
    const closed = await closeRequest(androidHost(), 'back');

    // The screen is still the one in front: its trigger has the focus again.
    expectClosedUnchanged(closed);
    expect(closed.names).toContain('Notifications');
  });

  test('Android: the confirmation pauses the setting and returns the focus to the trigger', android, async () => {
    const closed = await confirmation(androidHost());

    expect(closed.dialog).toBeNull();
    expect(closed.focused).toBe(TRIGGER);
    expect(closed.names).toContain('Paused');
    expect(closed.names).not.toContain('Enabled');
  });
});
