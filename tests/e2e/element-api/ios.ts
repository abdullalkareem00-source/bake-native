#!/usr/bin/env node
// examples/element-api on iOS (in examples/ios-brownfield): the checks of element-api/web.test.ts
// that do not need a hardware keyboard, driven with agent-device on an existing booted simulator.
//
//   E2E_IOS_DEVICE=<udid> E2E_IOS_SESSION=<name> node tests/e2e/element-api/ios.ts
//   ELEMENT_API_SKIP_INSTALL=1   reuse the installed app
//
// Build first: BAKE_APP=examples/element-api examples/ios-brownfield/build-octane.sh, then
// xcodebuild into tests/e2e/.out/ios-build (see video/ios.ts). Checks: opening the Dialog
// moves focus to its first button (read back through document.activeElement), the page behind
// leaves the accessibility tree (inert), closing returns focus to the trigger after the exit
// animation's `animationend` unmounted the content; @floating-ui/core popovers sit below the top
// anchors, flip above the bottom ones and shift inside at the right edge. Tab looping is covered
// by the web test and the core's tests (agent-device sends no Tab key on iOS). Ends by
// uninstalling the app and closing the session.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { agentDeviceCommand } from '../agent-device-runner.ts';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const udid = process.env.E2E_IOS_DEVICE;
if (!udid) throw new Error('E2E_IOS_DEVICE is not set (a booted simulator; this test never picks one)');
const session = process.env.E2E_IOS_SESSION || `e2e-ios-${udid}`;
const BUNDLE = 'com.bakenative.examples.brownfield';
const app = join(repo, 'tests/e2e/.out/ios-build/Build/Products/Debug-iphonesimulator/iOSBrownfield.app');

const ad = (...args) => {
  const [command, ...lead] = agentDeviceCommand();
  const r = spawnSync(command, [...lead, ...args, '--session', session, '--udid', udid, '--platform', 'ios'], {
    encoding: 'utf8',
  });
  return { ok: r.status === 0, out: `${r.stdout}${r.stderr}` };
};
const failures = [];
const ok = (s) => console.log(`ok   ${s}`);
const fail = (s) => {
  failures.push(s);
  console.log(`FAIL ${s}`);
};

/** The labels on screen (accessibility tree). An empty list when the snapshot failed (`lastSnapshotError`). */
let lastSnapshotError = '';
function labels() {
  const r = ad('snapshot', '--json');
  try {
    const j = JSON.parse(r.out.slice(r.out.indexOf('{')));
    const out = [];
    const walk = (n) => {
      if (!n || typeof n !== 'object') return;
      for (const k of ['label', 'value', 'name', 'text']) if (typeof n[k] === 'string' && n[k]) out.push(n[k]);
      for (const v of Object.values(n)) if (Array.isArray(v) || (v && typeof v === 'object')) walk(v);
    };
    walk(j);
    lastSnapshotError = out.length ? '' : 'an empty snapshot';
    return out;
  } catch {
    lastSnapshotError = `the snapshot failed: ${r.out.trim().split('\n').pop()}`;
    return [];
  }
}
// While the dialog is open only its content is in the accessibility tree (aria-modal: the host
// sets accessibilityViewIsModal), so the example repeats its log line inside the dialog. Where
// agent-device captures through XCTest (a window that does not fill the screen, e.g. the unfolded
// iPhone Duo) the modal hides everything else; the simulator's own AX snapshot shows it anyway.
function waitFor(what, pred, timeoutMs = 20_000) {
  const end = Date.now() + timeoutMs;
  let last = [];
  while (Date.now() < end) {
    last = labels();
    const hit = last.find(pred);
    if (hit) {
      ok(`${what}: ${hit}`);
      return hit;
    }
  }
  fail(
    `${what}: never (${last.length ? last.filter((l) => /focus|dialog|: (top|bottom)/.test(l)).join(' | ') : lastSnapshotError})`,
  );
  return null;
}
/** The frame (x, y, width, height) of the first node labeled `label` in the accessibility tree. */
function frameOf(label) {
  const r = ad('snapshot', '--json');
  let found = null;
  const walk = (n) => {
    if (found || !n || typeof n !== 'object') return;
    const f = n.rect ?? n.frame ?? n.bounds;
    if (n.label === label && f && typeof f.x === 'number') found = f;
    for (const v of Object.values(n)) if (Array.isArray(v) || (v && typeof v === 'object')) walk(v);
  };
  try {
    walk(JSON.parse(r.out.slice(r.out.indexOf('{'))));
  } catch {}
  return found;
}
// XCUITest calls a control under a dialog's full-screen scrim sibling "not hittable" although
// a tap reaches it (the host's hit test puts the dialog on top): tap its center instead.
const click = (label) => {
  const r = ad('click', `label="${label}"`);
  if (r.ok) return;
  const f = /not hittable/.test(r.out) && frameOf(label);
  if (f && ad('press', String(Math.round(f.x + f.width / 2)), String(Math.round(f.y + f.height / 2))).ok) return;
  fail(`click ${label}: ${r.out.trim().split('\n').pop()}`);
};

function run(extra) {
  const opened = ad(
    'open',
    BUNDLE,
    '--relaunch',
    '--launch-args',
    '-BakeE2EOpen',
    '--launch-args',
    'element-api',
    ...extra,
  );
  if (!opened.ok) throw new Error(`open: ${opened.out}`);
  waitFor('first screen', (l) => l === 'Open the dialog or a popover', 20_000);

  // Dialog: focus in, page behind inert, focus back after the exit animation.
  click('Open dialog');
  waitFor('focus moved into the dialog', (l) => l === 'dialog open, focus: dialog-first');
  const behind = labels();
  if (behind.includes('Edit profile') && !behind.includes('Open dialog'))
    ok('the page behind left the accessibility tree (inert)');
  else
    fail(
      `inert page still in the accessibility tree: ${behind.filter((l) => /Top left|Edit profile/.test(l)).join(' | ')}`,
    );
  click('Save');
  waitFor(
    'unmounted after the exit animation, focus back on the trigger',
    (l) => l === 'dialog unmounted after exit, focus: open-dialog',
  );
  if (labels().includes('Open dialog')) ok('the page is back in the accessibility tree');
  else fail('the page stayed inert');

  // Popovers: placement and position as @floating-ui/core computed them from element geometry.
  const at = {};
  for (const [label, id, placement] of [
    ['Top left', 'tl', 'bottom-start'],
    ['Top right', 'tr', 'bottom-start'],
    ['Bottom left', 'bl', 'top-start'],
    ['Bottom right', 'br', 'top-start'],
  ]) {
    click(label);
    const line = waitFor(`${id} popover`, (l) => l.startsWith(`${id}: `));
    if (line) {
      const m = /^\w+: (\S+) at (-?\d+),(-?\d+) in (\d+)$/.exec(line);
      if (m?.[1] === placement) ok(`${id}: ${placement}`);
      else fail(`${id}: expected ${placement}, got ${line}`);
      if (m) at[id] = [Number(m[2]), Number(m[3]), Number(m[4])];
    }
    click('Close');
  }
  if (at.tl?.[0] === 16 && at.bl?.[0] === 16) ok('left popovers start at their anchors (16)');
  else fail(`left popovers x: ${at.tl} ${at.bl}`);
  // Shifted to 8px inside the right edge, whatever the width: the popover (200 + padding and
  // border: 218) ends 8px before the page's right edge (the width the example logs).
  if (at.tr && at.br && [at.tr, at.br].every(([x, , w]) => x + 218 + 8 === w))
    ok(`right popovers shifted inside (x ${at.tr[0]} of ${at.tr[2]})`);
  else fail(`right popovers x: ${at.tr} ${at.br}`);
}

try {
  if (!process.env.ELEMENT_API_SKIP_INSTALL) {
    if (!existsSync(app)) throw new Error(`${app} is missing: build the brownfield app first`);
    execFileSync('xcrun', ['simctl', 'install', udid, app]);
  }
  // A plain launch, then a prewarmed one (the first screen prepared without JS, then adopted:
  // element reads after the adoption).
  for (const [name, extra] of [
    ['plain', []],
    ['prewarmed', ['--launch-args', '-BakeE2EPrewarm', '--launch-args', 'auto']],
  ]) {
    console.log(`---- ${name} launch`);
    run(extra);
  }
} finally {
  ad('close');
  // agent-device's close keeps the XCUITest runner warm, holding the simulator: stop it.
  spawnSync(
    process.execPath,
    [join(repo, 'tests/e2e/agent-device-runner.ts'), 'cleanup', '--session', session, '--udid', udid],
    { stdio: 'inherit' },
  );
  spawnSync('xcrun', ['simctl', 'uninstall', udid, BUNDLE]);
}
console.log(failures.length ? `element-api ios: ${failures.length} failure(s)` : 'element-api ios: ok');
process.exit(failures.length ? 1 : 0);
