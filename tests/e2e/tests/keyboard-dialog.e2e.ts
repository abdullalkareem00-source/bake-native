import { readFileSync } from 'node:fs';
import { expect, test } from 'e2e';
import type { App, Screen } from 'e2e';
import { PNG } from 'pngjs';
import { iosAction } from '../ios-target';

// A text field inside a fixed Dialog and the soft keyboard (examples/shadcn in the brownfield
// app, its "Invite people" Dialog: an email field above the role radios and the Send invite /
// Cancel buttons).
//
// - The Dialog opened on a scrolled page is drawn at once: its content was created off screen at
//   its scroll-0 place and waited for a scroll that never came, so the card stayed blank.
// - The keyboard shrinks only the visual viewport, as in Chromium (`interactive-widget`'s default,
//   `resizes-visual`): the layout viewport keeps its size and place, and so do `fixed` and
//   top-layer boxes. The field is above the keyboard, so nothing pans: the Dialog stays where it
//   was, its title below the navigation bar. (The host used to pan the Dialog up to bring its
//   buttons above the keyboard too, which put its title under the bar.)
// - Send invite, under the keyboard or not, is reachable: a drag pans the visual viewport first
//   (even under the Dialog's scroll lock), and a tap on Send invite where the drag left it
//   reaches it (the host and the core agree on where the panned Dialog is).
// - Once the keyboard is down the Dialog is back where it was and the field still shows what was
//   typed.
//
// Locate the email field in the accessibility tree and check its rendered pixels. Send invite
// is the only dark run at the panel's center column. Use screen points throughout, scaling the
// screenshot to the Application element's width.

const settle = () => new Promise((r) => setTimeout(r, 800));
const EMAIL = 'kai@acme.dev';

type Node = { type?: string; label?: string; rect?: { x: number; y: number; width: number; height: number } };

/** The full accessibility tree (agent-device's, with the system keyboard in it). */
function nodes(): Node[] {
  const out = iosAction(['snapshot', '--json']);
  return JSON.parse(out).data.nodes as Node[];
}

/** The Invite Dialog's title, from the accessibility tree (points; it moves with a pan). */
function titleRect(): { x: number; y: number; width: number; height: number } {
  const p = nodes().find((n) => n.type === 'StaticText' && n.label === 'Invite to Acme' && n.rect)?.rect;
  if (!p) throw new Error('no Invite Dialog title in the accessibility tree');
  return p;
}

/** The navigation bar's bottom edge (points). */
function barBottom(): number {
  const bar = nodes().find((n) => n.type === 'NavigationBar' && n.rect)?.rect;
  if (!bar) throw new Error('no navigation bar in the accessibility tree');
  return bar.y + bar.height;
}

/** The soft keyboard's top edge (points), or undefined when no keyboard is up. */
function keyboardTop(): number | undefined {
  const k = nodes().find((n) => n.type === 'Keyboard' && (n.rect?.height ?? 0) > 100);
  return k?.rect?.y;
}

function typeText(text: string) {
  iosAction(['type', text]);
}

/** A tap on the Dialog's description: text that takes no focus, so the field loses it (the
 * focus goes to the body, as in Chromium) and the keyboard goes down. Return would not: Enter
 * keeps the focus in its field. */
async function tapDescription(screen: Screen) {
  const d = nodes().find((n) => n.label?.startsWith('They get an email') && n.rect);
  if (!d?.rect) throw new Error('no Dialog description on screen');
  await screen.tapAt({ x: d.rect.x + d.rect.width / 2, y: d.rect.y + d.rect.height / 2 });
}

type Shot = { png: PNG; k: number };

/** The screen's width and the Dialog panel's center column, in points (the accessibility tree's). */
let geometry: { width: number; center: number } | undefined;
function screenGeometry(): { width: number; center: number } {
  if (geometry) return geometry;
  const all = nodes();
  const screen = all.find((n) => n.type === 'Application' && n.rect)?.rect;
  const panel = all.find((n) => n.label === 'Send invite' && n.rect)?.rect;
  if (!screen || !panel) throw new Error('no Application element or Invite Dialog panel in the accessibility tree');
  geometry = { width: screen.width, center: panel.x + panel.width / 2 };
  return geometry;
}

async function shot(app: App, label: string): Promise<Shot> {
  const png = PNG.sync.read(readFileSync(await app.screenshot(label)));
  return { png, k: png.width / screenGeometry().width };
}

function luminance(s: Shot, x: number, y: number): number {
  const px = Math.round(x * s.k),
    py = Math.round(y * s.k);
  const i = (py * s.png.width + px) * 4;
  const d = s.png.data;
  return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
}

/** Send invite: the dark run (at least 24 pt tall) at the panel's center column, top to bottom
 *  in points; undefined when none (covered, or the Dialog's content not drawn). */
function sendInvite(s: Shot, below = 0): { top: number; bottom: number } | undefined {
  const height = s.png.height / s.k;
  let start = -1;
  for (let y = Math.max(below, 100); y < height; y += 0.5) {
    const dark = luminance(s, screenGeometry().center, y) < 60;
    if (dark && start < 0) start = y;
    if (!dark && start >= 0) {
      if (y - start >= 24) return { top: start, bottom: y };
      start = -1;
    }
  }
  return undefined;
}

function fieldRect() {
  const rect = nodes().find((n) => n.label === 'Invite email' && n.rect)?.rect;
  if (!rect) throw new Error('no Invite email field in the accessibility tree');
  return rect;
}

/** Dark pixels (text) in the field's left part: what it shows. */
function fieldInk(s: Shot, field: ReturnType<typeof fieldRect>): number {
  const y = field.y + field.height / 2;
  let n = 0;
  for (let x = field.x + 4; x < field.x + Math.min(field.width, 124); x += 1)
    for (let dy = -7; dy <= 7; dy += 1) if (luminance(s, x, y + dy) < 110) n++;
  return n;
}

/** Send invite above the keyboard (`top`): where it is, or after a slow drag up on the Dialog
 *  (the visual viewport pans first). */
async function reachSendInvite(app: App, screen: Screen, top: number, label: string) {
  let b = sendInvite(await shot(app, label));
  if (b && b.bottom <= top) return b;
  // From the Dialog's middle, well above the keyboard (whose window takes touches a little above
  // what it draws).
  await screen.swipe({
    from: { x: screenGeometry().center, y: top - 120 },
    to: { x: screenGeometry().center, y: top - 320 },
    duration: 900,
  });
  await settle();
  b = sendInvite(await shot(app, `${label}, after a drag`));
  expect(b, `${label}: Send invite after a drag up on the Dialog`).toBeDefined();
  expect(b!.bottom, `${label}: a drag brings Send invite above the keyboard (top ${top})`).toBeLessThanOrEqual(top);
  return b!;
}

async function openInvite(screen: Screen) {
  const invite = screen.getByRole('button', 'Invite people').first();
  await screen.scrollUntilVisible(invite, { direction: 'down' });
  await invite.tap();
  await settle();
}

test(
  'a field in a fixed Dialog: the keyboard moves nothing it does not cover, and the field keeps its value (iOS)',
  { platforms: ['ios'], timeout: 300000 },
  async ({ app, device, screen }: any) => {
    await device.openApp('com.bakenative.examples.brownfield', {
      relaunch: true,
      launchArguments: ['-BakeE2EOpen', 'shadcn'],
    });
    await openInvite(screen);

    // Drawn at once, on the scrolled page.
    const opened = await shot(app, 'dialog-open');
    const button = sendInvite(opened);
    expect(button, 'Send invite is drawn when the Dialog opens').toBeDefined();
    const field = fieldRect();
    const y = field.y + field.height / 2;
    expect(fieldInk(opened, field), 'the empty field').toBeLessThan(20);
    const before = titleRect();
    const bar = barBottom();
    expect(before.y, 'the Dialog opens below the navigation bar').toBeGreaterThanOrEqual(bar);

    // Focus and type: the keyboard is up (a hardware keyboard would leave nothing to check).
    await screen.tapAt({ x: screenGeometry().center, y });
    typeText(EMAIL);
    await settle();
    const top = keyboardTop();
    expect(top, 'the soft keyboard is up').toBeDefined();
    expect(y + 20, 'the field is above the keyboard (nothing to reveal)').toBeLessThanOrEqual(top!);
    const up = await shot(app, 'keyboard-up');
    expect(fieldInk(up, field), 'the field shows the typed value where it was').toBeGreaterThan(40);
    const still = titleRect();
    expect(
      Math.abs(still.y - before.y),
      `the Dialog stays put with the keyboard up (was at ${before.y}, now ${still.y})`,
    ).toBeLessThanOrEqual(1);
    expect(still.y, "the Dialog's title stays below the navigation bar").toBeGreaterThanOrEqual(bar);
    // Send invite: above the keyboard, or brought up by a drag.
    await reachSendInvite(app, screen, top!, 'keyboard-up');
    expect(
      fieldInk(await shot(app, 'keyboard-up, reached'), fieldRect()),
      'the field shows the typed value',
    ).toBeGreaterThan(40);

    // A tap on the description puts the keyboard away: the Dialog is back in place and the field
    // shows the value.
    await tapDescription(screen);
    await settle();
    expect(keyboardTop(), 'the keyboard is down').toBeUndefined();
    const down = await shot(app, 'keyboard-down');
    const back = sendInvite(down);
    expect(back, 'Send invite after the keyboard went down').toBeDefined();
    expect(Math.abs(back!.top - button!.top)).toBeLessThanOrEqual(1);
    expect(fieldInk(down, field), 'the field still shows the typed value').toBeGreaterThan(40);

    // Focused again, Send invite takes a tap where the panned Dialog shows it.
    await screen.tapAt({ x: screenGeometry().center, y });
    await settle();
    const again = await reachSendInvite(app, screen, keyboardTop() ?? top!, 'keyboard-up-again');
    await screen.tapAt({ x: screenGeometry().center, y: (again.top + again.bottom) / 2 });
    await expect(screen.getByText(EMAIL + ' joins as member.')).toBeVisible();
  },
);
