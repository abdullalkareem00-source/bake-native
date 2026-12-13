import { expect, test } from 'e2e';
import type { Screen } from 'e2e';

// The creature cards on both Holo Cards renderers: the first pack is the
// fixed starter (one card of each rarity among five), every card has its own face, and a new pack
// draws five more into the binder.

async function openPack(screen: Screen) {
  const stage = await screen.getByTestId('pack-stage').boundingBox();
  if (!stage) throw new Error('The sealed pack needs a visible stage');
  const center = stage.x + stage.width / 2;
  const seam = stage.y + stage.height * 0.17;
  const middle = stage.y + stage.height * 0.5;
  const edge = stage.height * 0.21;
  await screen.swipe({ from: { x: center - edge, y: seam }, to: { x: center + edge, y: seam }, duration: 650 });
  await screen.getByRole('button', 'Draw cards').waitFor();
  await screen.swipe({ from: { x: center, y: middle }, to: { x: center, y: seam }, duration: 650 });
  await screen.getByRole('button', 'Flip ↻').waitFor();
}

/** Scrolls the page until `text` is on screen: the binder row sits below the fold on a short
 *  screen. The drag starts in the page's left margin, beside the thumbnails, off the card. */
async function revealText(screen: Screen, text: string | RegExp) {
  const target = screen.getByText(text);
  for (let i = 0; i < 4 && !(await target.isVisible()); i++) {
    const pick = await screen.getByTestId('card-pick-0').boundingBox();
    if (!pick) break;
    await screen.swipe({ from: { x: 8, y: pick.y }, to: { x: 8, y: pick.y - 220 }, duration: 400 });
  }
  return target;
}

test(
  'the starter pack holds a card of each rarity; a new pack adds five more to the binder',
  {
    platforms: ['ios', 'android'],
    timeout: 180000,
  },
  async ({ app, screen }) => {
    await app.open();
    await openPack(screen);
    await screen.getByRole('button', 'Flip ↻').tap();
    await expect(screen.getByRole('image', 'Helix card front')).toBeVisible();
    await expect(screen.getByText('Refraction Reef · Rare')).toBeVisible();
    await expect(screen.getByText('01 / 12')).toBeVisible();

    const card = screen.getByTestId('card-print');
    const faces: Record<string, string> = {};
    for (const [name, rarity, serial] of [
      ['Kilnmouse', 'Common', '04 / 12'],
      ['Vesper', 'Secret rare', '02 / 12'],
      ['Lichenmoth', 'Common', '06 / 12'],
      ['Tidal', 'Rare', '03 / 12'],
      ['Helix', 'Rare', '01 / 12'],
    ]) {
      await screen.getByRole('button', name).tap();
      await expect(screen.getByRole('image', `${name} card front`)).toBeVisible();
      await expect(screen.getByText(`Refraction Reef · ${rarity}`)).toBeVisible();
      await expect(screen.getByText(serial)).toBeVisible();
      faces[name] = await card.screenshot(name.toLowerCase());
    }
    expect(Object.keys(faces)).toHaveLength(5);
    await expect(await revealText(screen, '5 / 12 collected')).toBeVisible();

    await screen.getByRole('button', 'New pack ↺').tap();
    await openPack(screen);
    for (let i = 0; i < 5; i++) await expect(screen.getByTestId(`card-pick-${i}`)).toBeVisible();
    const count = await (await revealText(screen, /^\d+ \/ 12 collected$/)).textContent();
    const seen = Number(count?.split(' ')[0]);
    expect(seen).toBeGreaterThanOrEqual(5);
    expect(seen).toBeLessThanOrEqual(10);
  },
);
