import { expect, test } from 'e2e';

// A posted tap after the page scrolled (Windows, e2e.windows.config.ts target `windows`): the
// core reports rects at scroll 0, the engine moves them by the page's and the containers' scroll
// offsets, so the tap lands where the node is on screen. The Controls demo of examples/app is
// taller than the window: its "Rate this demo" button starts below the fold.

test(
  'a posted tap lands on the node after the page scrolled (Windows)',
  { platforms: ['windows'] },
  async ({ app, screen }) => {
    await app.open();
    await screen.getByRole('button', 'Controls').tap();
    const rate = screen.getByRole('button', 'Rate this demo');
    await expect(rate).toHaveCount(1);
    const before = await rate.boundingBox();
    await rate.scrollIntoView();
    const after = await rate.boundingBox();
    // The page really scrolled (the node moved up on screen).
    expect(after!.y).toBeLessThan(before!.y - 100);
    await rate.tap();
    await expect(screen.getByRole('button', 'Done')).toBeVisible();
  },
);
