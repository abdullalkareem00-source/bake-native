import { expect, test } from 'e2e';
import type { Screen } from 'e2e';
import { iosAction } from '../ios-target';

// A drag on a fixed view after the page scrolled (examples/ios-brownfield, its "Sticky and fixed"
// screen: tests/sticky, the level bar in the fixed footer, `touch-action: none`).
//
// - The core hit-tests a fixed view where it is on screen: the host reports the page's scroll
//   offset (`Scroll` with target NONE) before the touch, so the press lands on the bar and not on
//   whatever was under it at scroll 0.
// - `touch-action: none` keeps the touch: the page's scroll view does not pan for it (no
//   `pointercancel` halfway), so every move reaches the bar and the level follows the finger to
//   the end of the drag.

async function openSticky(screen: Screen) {
  const row = screen.getByText('Sticky and fixed', { exact: true }).first();
  await screen.scrollUntilVisible(row, { direction: 'down' });
  await row.tap();
  await expect(screen.getByTestId('level')).toBeVisible();
}

test(
  'a fixed bar takes a drag after the page scrolled (iOS)',
  { platforms: ['ios'] },
  async ({ app, device, screen }: any) => {
    await app.open();
    await openSticky(screen);
    await expect(screen.getByText('Level 0')).toBeVisible();
    const viewport: { width: number; height: number } = await device.viewport();
    const hasFooter = (await screen.getByTestId('footer').count()) > 0;
    const footerLoc = hasFooter ? screen.getByTestId('footer') : screen.getByTestId('level');
    const maxBottomMargin = hasFooter ? 48 : 56;
    const footerBefore = (await footerLoc.boundingBox())!;
    expect(footerBefore.y + footerBefore.height).toBeGreaterThanOrEqual(viewport.height - maxBottomMargin);
    expect(footerBefore.y + footerBefore.height).toBeLessThanOrEqual(viewport.height + 2);
    const rowBefore = (await screen.getByText('Row A1').boundingBox())!;
    // Scroll the page well past the first screen (the large title collapses).
    for (let i = 0; i < 3; i++) await screen.swipe({ direction: 'down' });
    await new Promise((r) => setTimeout(r, 1000));
    // Row A1 scrolled off (out of the accessibility tree) or at least well up.
    const rows = screen.getByText('Row A1');
    if ((await rows.count()) > 0) expect((await rows.boundingBox())!.y).toBeLessThan(rowBefore.y - 100);
    // The fixed footer must stay pinned to the bottom of the viewport after scrolling.
    const footerAfter = (await footerLoc.boundingBox())!;
    expect(Math.abs(footerAfter.y - footerBefore.y)).toBeLessThanOrEqual(2);
    expect(footerAfter.y + footerAfter.height).toBeGreaterThanOrEqual(viewport.height - maxBottomMargin);
    expect(footerAfter.y + footerAfter.height).toBeLessThanOrEqual(viewport.height + 2);
    const bar = (await screen.getByTestId('level').boundingBox())!;
    const y = bar.y + bar.height / 2;
    // Left to right across the bar, with a small vertical wobble a finger has: 0.1 to 0.9 of it.
    await screen.swipe({
      from: { x: bar.x + bar.width * 0.1, y },
      to: { x: bar.x + bar.width * 0.9, y: y - 6 },
      duration: 600,
    });
    await expect(screen.getByText('Level 9')).toBeVisible();
    // A tap near the start sets it back (a press alone, no move).
    await screen.tapAt({ x: bar.x + bar.width * 0.2, y });
    await expect(screen.getByText('Level 2')).toBeVisible();
  },
);

/** The leading-edge back swipe (agent-device `gesture swipe right-edge`: from the left screen edge
 *  at mid height), on the session the run's mobile engine holds. */
function edgeSwipe(): string {
  return iosAction(['gesture', 'swipe', 'right-edge']).trim();
}

// The edge swipe starts on the fixed pad at the left edge (`touch-action: none`): the pad gets
// the moves and the screen stays (BakeBackSwipeGuard holds the navigation controller's back swipes).
test(
  'a drag from the left edge on touch-action: none content is not a back swipe (iOS)',
  { platforms: ['ios'] },
  async ({ app, screen }) => {
    await app.open();
    await openSticky(screen);
    await expect(screen.getByText('Edge', { exact: true })).toBeVisible();
    edgeSwipe();
    await new Promise((r) => setTimeout(r, 1000));
    await expect(screen.getByTestId('level')).toBeVisible();
    await expect(screen.getByText('Edge moved')).toBeVisible();
  },
);

// An absolute popover painted entirely outside its 0-height relative anchor (`overflow:
// visible`) takes the tap: UIKit asks a view's children only inside its bounds, so ElementView's
// hit test also asks them outside a box that does not clip (as Chromium hits them).
test('a child painted outside a non-clipping box takes taps (iOS)', { platforms: ['ios'] }, async ({ app, screen }) => {
  await app.open();
  await openSticky(screen);
  await screen.getByText('Popover 0').tap();
  await expect(screen.getByText('Popover 1')).toBeVisible();
});
