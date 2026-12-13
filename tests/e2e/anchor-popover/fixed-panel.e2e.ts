import { expect, test } from 'e2e';

// tests/anchor-popover: a menu anchored (CSS anchor positioning) to a trigger in a full-screen
// `position: fixed` panel, opened after the page under the panel has been scrolled. The menu
// opens right under its trigger, on screen. On native targets it once opened at the trigger's
// unscrolled document position: above the screen, by as much as the page was scrolled.

const BUNDLE = 'com.bakenative.examples.brownfield';

async function menuUnderTrigger(screen: any, native = false) {
  const open = screen.getByRole('button', 'Open panel');
  // The mobile engine scrolls with swipes (it has no scrollIntoView).
  if (native) for (let i = 0; i < 12 && !(await open.isVisible()); i++) await screen.swipe({ direction: 'down' });
  else await open.scrollIntoView();
  await open.tap();
  const trigger = screen.getByRole('button', 'Actions');
  await trigger.tap();
  const copy = screen.getByRole('menuitem', 'Copy');
  await expect(copy).toBeVisible();
  const t = await trigger.boundingBox();
  const c = await copy.boundingBox();
  // Under the trigger (4px offset, the menu's border and padding), at its left edge.
  expect(c.y, `menu item at y ${c.y}, trigger bottom ${t.y + t.height}`).toBeGreaterThanOrEqual(t.y + t.height);
  expect(c.y).toBeLessThan(t.y + t.height + 40);
  expect(Math.abs(c.x - t.x)).toBeLessThan(12);
}

test(
  'a menu anchored in a fixed panel opens under its trigger over a scrolled page (Chromium)',
  { platforms: ['web'] },
  async ({ app, screen }) => {
    await app.open('/');
    await menuUnderTrigger(screen);
  },
);

test(
  'a menu anchored in a fixed panel opens under its trigger over a scrolled page (iOS)',
  { platforms: ['ios'] },
  async ({ device, screen }: any) => {
    await device.openApp(BUNDLE, {
      relaunch: true,
      launchArguments: ['-BakeE2EOpen', 'anchor-popover', '-AppleLanguages', '(en)'],
    });
    await menuUnderTrigger(screen, true);
  },
);
