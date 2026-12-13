import { expect } from 'e2e';
// `test` with the Android legs' `adb` worker fixture (it is set up only for a test that names it).
import { test } from '../android/fixtures.ts';
import type { Screen } from 'e2e';
import { exampleApk } from '../android-app/build.ts';

// A modal locks the page behind it (examples/shadcn): while a Dialog or a Sheet is open the page
// does not scroll under a drag on its scrim, and a tap on the scrim closes it. The example locks
// the page as Radix does, `document.body.style.overflow = 'hidden'` (src/ui/scroll-lock.ts);
// Chromium stops the user's scrolling on an overflow-hidden body, and the native targets take
// body's overflow for the viewport (the core's Root record locks the page scroller).
//
// The page's position is the opener's: the button that opened the modal is where it was once
// the modal closed (a scroll of the page would have moved it). The scroll attempt is a touch drag
// on the scrim on iOS and Android, and wheel scrolls over the modal on web and Windows (the web
// engine's path swipe is a mouse drag, which a person does not scroll with: its release outside
// the modal is a click; the Windows engine's viewport swipe is wheel notches).

const settle = () => new Promise((r) => setTimeout(r, 900));

type Box = { x: number; y: number; width: number; height: number };

async function boxOf(screen: Screen, role: 'button', name: string): Promise<Box> {
  const b = await screen.getByRole(role, name).first().boundingBox();
  if (!b) throw new Error(`no box for ${role} ${name}`);
  return b;
}

/** Opens the modal from `opener` (scrolled into view), tries to scroll the page (`scroll`, at a
 *  scrim point), taps the scrim there, and checks the page did not move and the modal closed.
 *  `title` is a text only the open modal shows; `scrimY(title, opener)` picks the scrim point's y
 *  outside its panel (on iOS the title's box is the whole panel: the modal is one element). */
type Scroll = (screen: Screen, x: number, y: number) => Promise<void>;

/** A finger drag down the scrim, ending at the scrim point (an unlocked page scrolls up under it:
 *  the openers sit low on the page, which can be at its end). */
const drag: Scroll = async (screen, x, y) => {
  await screen.swipe({ from: { x, y: Math.max(10, y - 300) }, to: { x, y }, duration: 400 });
};

/** Wheel scrolls down and up over the modal (the viewport's center). */
const wheel: Scroll = async (screen) => {
  await screen.swipe({ direction: 'up' });
  await settle();
  await screen.swipe({ direction: 'up' });
  await settle();
  await screen.swipe({ direction: 'down' });
};

/** Brings the opener on screen, scrolling the page `direction`. */
type Reveal = (screen: Screen, opener: string, direction: 'up' | 'down') => Promise<void>;

const scrollTo: Reveal = (screen, opener, direction) =>
  screen.scrollUntilVisible(screen.getByRole('button', opener).first(), { direction });

/** Android: the engine's viewport scroll is a short slow drag there (about 50 px a step), too
 *  short to reach the openers within the scroll's timeout; long finger drags across the page
 *  instead (device pixels), until the opener is in the screen's tree. */
const dragTo: Reveal = async (screen, opener, direction) => {
  for (let i = 0; i < 20; i++) {
    if ((await screen.tree()).includes(`button "${opener}"`)) return;
    const [from, to] = direction === 'down' ? [1500, 800] : [800, 1500];
    await screen.swipe({ from: { x: 540, y: from }, to: { x: 540, y: to }, duration: 300 });
    await settle();
  }
  throw new Error(`${opener} did not come on screen`);
};

async function lockedWhileOpen(
  screen: Screen,
  scroll: Scroll,
  reveal: Reveal,
  opener: string,
  title: string,
  x: number,
  scrimY: (title: Box, opener: Box) => number,
  direction: 'up' | 'down',
) {
  const button = screen.getByRole('button', opener).first();
  await reveal(screen, opener, direction);
  const before = await boxOf(screen, 'button', opener);
  await settle();
  await button.tap();
  await settle();
  await expect(screen.getByText(title)).toBeVisible();
  const t = await screen.getByText(title).first().boundingBox();
  // Where the page is with the modal open (the tap brought the opener on screen first). iOS keeps
  // the page out of the accessibility tree while the modal is open: there the opener is measured
  // once it closed, against where it was before the tap.
  const moved = await boxOf(screen, 'button', opener).catch(() => undefined);
  const y = scrimY(t!, moved ?? before);
  await scroll(screen, x, y);
  await settle();
  await expect(screen.getByText(title), 'the scroll attempt leaves it open').toBeVisible();
  // Web: the page behind is still in the accessibility tree; it has not moved under the modal.
  if (moved) {
    const now = await boxOf(screen, 'button', opener);
    expect(
      Math.abs(now.y - moved.y),
      `the page behind did not scroll while open (${moved.y}, then ${now.y})`,
    ).toBeLessThanOrEqual(2);
  }
  await screen.tapAt({ x, y });
  await settle();
  await expect(screen.getByText(title), 'a tap on the scrim closes it').toBeHidden();
  await expect(
    screen.getByRole('button', opener).first(),
    'the opener is still on screen (the page behind did not scroll)',
  ).toBeVisible({ timeout: 3000 });
  const after = await boxOf(screen, 'button', opener);
  const base = moved ?? before;
  expect(
    Math.abs(after.y - base.y),
    `the page behind did not scroll (opener at ${base.y}, then ${after.y})`,
  ).toBeLessThanOrEqual(2);
  // Closed, the lock is gone: the same scroll moves the page.
  await scroll(screen, x, y);
  await settle();
  // Off screen (scrolled away) counts as moved.
  const free = await screen
    .getByRole('button', opener)
    .first()
    .boundingBox()
    .catch(() => undefined);
  expect(
    !free || Math.abs(free.y - after.y) > 20,
    `the page scrolls again once it closed (${after.y}, then ${free?.y})`,
  ).toBe(true);
}

/** `sheetGap`: how far above the bottom Sheet's title its scrim is (Android's panel has a drag
 *  handle and more padding above the title than the other targets). */
async function flows(screen: Screen, scroll: Scroll, reveal: Reveal = scrollTo, sheetGap = 80) {
  // The Dialog: centered, 1 rem from the sides; the scrim's left margin, at the opener's height
  // (on screen), low enough for the drag up.
  await lockedWhileOpen(
    screen,
    scroll,
    reveal,
    'Invite people',
    'Invite to Acme',
    6,
    (_t, o) => Math.max(o.y, 320),
    'down',
  );
  // The bottom Sheet: the scrim above its panel.
  await lockedWhileOpen(screen, scroll, reveal, 'Review seat change', 'Change seats', 40, (t) => t.y - sheetGap, 'up');
}

test(
  "a modal's scrim does not scroll the page behind it, and a tap there closes it (web)",
  { platforms: ['web'] },
  async ({ app, screen }) => {
    await app.open('/');
    await flows(screen, wheel);
  },
);

test(
  "a modal's scrim does not scroll the page behind it, and a tap there closes it (iOS)",
  { platforms: ['ios'], timeout: 240000 },
  async ({ device, screen }: any) => {
    await device.openApp('com.bakenative.examples.brownfield', {
      relaunch: true,
      launchArguments: ['-BakeE2EOpen', 'shadcn'],
    });
    await settle();
    await flows(screen, drag);
  },
);

test(
  "a modal's scrim does not scroll the page behind it, and a tap there closes it (Android)",
  { platforms: ['android'], timeout: 600000 },
  async ({ adb, device, screen }: any) => {
    await adb.install(process.env.BAKE_ANDROID_APP_APK ?? exampleApk('shadcn'));
    await device.openApp('com.bakenative.example', { relaunch: true });
    await settle();
    await flows(screen, drag, dragTo, 300);
  },
);

// Windows: wheel notches over the modal, as on web (the engine's viewport swipe is the wheel).
test(
  "a modal's scrim does not scroll the page behind it, and a tap there closes it (Windows)",
  { platforms: ['windows'] },
  async ({ screen }) => {
    await settle();
    await flows(screen, wheel);
  },
);
