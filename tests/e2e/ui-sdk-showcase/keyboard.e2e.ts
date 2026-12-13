import { expect, test } from 'e2e';
import { agentDevice, liveSession } from '../agent-device-runner.ts';
import { iosDevice } from '../ios-target';

// examples/ui-sdk-showcase, the Services filter and the soft keyboard: a tap anywhere else takes
// the focus from the field, as in Chromium (the focus goes to what was tapped when it can take
// it, else to the body), and a field that loses the focus gives the keyboard up. The same when the
// field goes away (another view tab unmounts it). The core owns the focus; the iOS host only
// follows it (a focused text control is first responder, nothing else is).
// - a <button> (Clear, beside the field): the keyboard goes down and the button clears the filter;
// - plain text ("1 of 6 need attention", under the field): the keyboard goes down;
// - another view tab: the field is unmounted, the keyboard goes down.
// A tap on another field (the keyboard stays) is in tests/e2e/keyboard-focus.
// On iOS the keyboard is read from the system (the soft keyboard in XCTest's accessibility tree),
// not from a flag of ours; Chromium is the reference for where the focus goes.

/** Whether the system's soft keyboard is up (iOS): the keyboard element XCTest lists. */
function keyboardUp(): boolean {
  const session = liveSession(iosDevice());
  if (!session) throw new Error(`no agent-device session holds ${iosDevice()}`);
  const out = String(
    agentDevice(['snapshot', '--json', '--session', session], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 60000,
    }),
  );
  const nodes = JSON.parse(out).data.nodes as { type?: string; rect?: { height: number } }[];
  return nodes.some((n) => n.type === 'Keyboard' && (n.rect?.height ?? 0) > 100);
}

async function waitKeyboard(up: boolean, what: string) {
  const end = Date.now() + 8000;
  let now = keyboardUp();
  while (now !== up && Date.now() < end) {
    await new Promise((r) => setTimeout(r, 400));
    now = keyboardUp();
  }
  expect(now, `${what}: soft keyboard ${up ? 'up' : 'down'}`).toBe(up);
}

/** Waits until `loc` stops moving (a scroll's momentum has ended), so a tap lands on it. */
async function settle(loc: any) {
  await new Promise((r) => setTimeout(r, 1000));
  let last = '';
  for (let i = 0; i < 20; i++) {
    const b = JSON.stringify(await loc.boundingBox());
    if (b === last) return;
    last = b;
    await new Promise((r) => setTimeout(r, 250));
  }
}

/** Brings `loc` to a y of about 250 (below the toolbar, above where the keyboard comes up) with a
 * slow drag (no fling), so a tap lands on it and not on the toolbar or the keyboard. */
async function toMiddle(screen: any, loc: any) {
  await settle(loc);
  const b = await loc.boundingBox();
  const dy = Math.max(-300, Math.min(300, 250 - b.y));
  if (Math.abs(dy) > 40) {
    await screen.swipe({ from: { x: 233, y: 400 }, to: { x: 233, y: 400 + dy }, duration: 900 });
    await settle(loc);
  }
}

/** Focuses the filter (and, on iOS, sees the keyboard come up). */
async function focusFilter(screen: any, ios: boolean) {
  const field = screen.getByRole('textbox', 'Filter services');
  // Clear shrinks the list and the scroll offset clamps: the field may be above the viewport.
  if (ios) {
    await screen.scrollUntilVisible(field, { direction: 'up' });
    await toMiddle(screen, field);
  }
  await field.tap();
  if (ios) await waitKeyboard(true, 'the field tapped');
  else await expect(field).toBeFocused();
  return field;
}

async function flows(screen: any, ios: boolean) {
  // A <button>: Clear, which the first keystroke puts beside the field. The keyboard goes down
  // and the press clears the filter.
  let field = await focusFilter(screen, ios);
  await field.pressSequentially('c');
  const clear = screen.getByRole('button', 'Clear');
  await expect(clear).toBeVisible();
  await clear.tap();
  if (ios) await waitKeyboard(false, 'a <button> tapped');
  else await expect(field).not.toBeFocused();
  if (ios) await screen.scrollUntilVisible(field, { direction: 'up' });
  await expect(field).toHaveValue('');

  // Plain text, nothing focusable under it: the focus goes to the body.
  field = await focusFilter(screen, ios);
  await screen.getByText('1 of 6 need attention').tap();
  if (ios) await waitKeyboard(false, 'plain text tapped');
  else await expect(field).not.toBeFocused();

  // Another view: the tab unmounts the panel the field is in.
  await focusFilter(screen, ios);
  // The view tabs: role tab in Chromium; on iOS, buttons with test ids.
  const tab = (name: string) =>
    ios ? screen.getByTestId(`views-${name.toLowerCase()}`) : screen.getByRole('tab', name);
  await tab('Deploys').tap();
  await expect(screen.getByRole('textbox', 'Filter services')).toHaveCount(0);
  if (ios) await waitKeyboard(false, 'the field unmounted by another tab');
  // The other panel's height moves the page; find the tabs again.
  if (ios) await screen.scrollUntilVisible(tab('Services'), { direction: 'up' });
  await tab('Services').tap();
  await expect(screen.getByRole('textbox', 'Filter services')).toHaveCount(1);
}

test(
  'a tap elsewhere or another tab takes the focus from the filter (web, Chromium)',
  { platforms: ['web'] },
  async ({ app, screen }) => {
    await app.open('/');
    await flows(screen, false);
  },
);

test(
  'a tap elsewhere or another tab sends the keyboard down (iOS)',
  { platforms: ['ios'] },
  async ({ device, screen }: any) => {
    await device.openApp('com.bakenative.examples.brownfield', {
      relaunch: true,
      launchArguments: ['-BakeE2EOpen', 'ui-sdk-showcase'],
    });
    await screen.scrollUntilVisible(screen.getByRole('textbox', 'Filter services'), { direction: 'down' });
    await flows(screen, true);
  },
);

// The command palette, a top-layer Dialog near the top of the screen, and the keyboard: as in
// Chromium (`interactive-widget=resizes-visual`, its default) the keyboard shrinks only the
// visual viewport, so a fixed box whose focused field it does not cover stays where it is. The
// host used to pan the visual viewport up to bring the palette's list above the keyboard too.
test(
  'the command palette stays put when the keyboard comes up (iOS)',
  { platforms: ['ios'] },
  async ({ device, screen }: any) => {
    await device.openApp('com.bakenative.examples.brownfield', {
      relaunch: true,
      launchArguments: ['-BakeE2EOpen', 'ui-sdk-showcase'],
    });
    const opener = screen.getByRole('button', 'Search commands').first();
    await screen.scrollUntilVisible(opener, { direction: 'up' });
    await opener.tap();
    const field = screen.getByRole('textbox', 'Search commands').first();
    await field.waitFor();
    await settle(field);
    const before = await field.boundingBox();
    await field.tap();
    await waitKeyboard(true, 'the palette field tapped');
    await settle(field);
    const after = await field.boundingBox();
    expect(
      Math.abs(after.y - before.y),
      `the palette stays put (field at ${before.y}, now ${after.y})`,
    ).toBeLessThanOrEqual(1);
    await field.pressSequentially('dep');
    await expect(field).toHaveValue('dep');
  },
);
