import { expect } from 'e2e';
import { PNG } from 'pngjs';
import { test } from '../android/fixtures.ts';

type Rect = { x: number; y: number; width: number; height: number };

function sample(png: PNG, box: Rect, u: number, v: number) {
  const x = Math.round(box.x + box.width * u);
  const y = Math.round(box.y + box.height * v);
  return png.data.subarray((y * png.width + x) * 4, (y * png.width + x) * 4 + 3);
}

// Measure the middle of the name band, away from the title and kind. Helix is
// framed in prism pink and Vesper in umbra purple.
function bandChroma(png: PNG, card: Rect) {
  let sum = 0;
  for (const v of [0.069, 0.081, 0.093]) {
    for (const u of [0.4, 0.45, 0.5, 0.55, 0.6]) {
      const [r, , b] = sample(png, card, u, v);
      sum += r - b;
    }
  }
  return sum / 15;
}

// Median of neighboring columns avoids the rounded corners and dark details at the border.
function topEdge(png: PNG, card: Rect, stageTop: number, u: number) {
  const rows: number[] = [];
  for (let dx = -4; dx <= 4; dx++) {
    const x = Math.round(card.x + card.width * u) + dx;
    for (let y = Math.ceil(stageTop); y < card.y + card.height * 0.25; y++) {
      const i = (y * png.width + x) * 4;
      if (Math.max(png.data[i], png.data[i + 1], png.data[i + 2]) > 110) {
        rows.push(y);
        break;
      }
    }
  }
  if (rows.length < 5) throw new Error('Could not locate the printed top edge');
  return rows.sort((a, b) => a - b)[Math.floor(rows.length / 2)];
}

test(
  'creature colors survive repeated flips and the next card still tilts',
  {
    platforms: ['android'],
    timeout: 120000,
  },
  async ({ app, screen, adb }) => {
    await app.open();
    await screen.getByRole('button', 'Tear seal').tap();
    await screen.getByRole('button', 'Draw cards').tap();
    const flip = screen.getByRole('button', 'Flip ↻');
    await expect(flip).toBeVisible();
    await flip.tap();
    await expect(screen.getByText('Front')).toBeVisible();
    await expect(screen.getByRole('button', 'Helix')).toBeVisible();

    const shot = async () => PNG.sync.read(await adb.screencap());
    const first = await shot();
    const stage = await screen.getByTestId('card-stage').boundingBox();
    if (!stage) throw new Error('Missing card stage');
    const scale = first.width / (2 * stage.x + stage.width);
    const print = await screen.getByTestId('card-print').boundingBox();
    if (!print) throw new Error('Missing card print');
    const card = { x: print.x * scale, y: print.y * scale, width: print.width * scale, height: print.height * scale };
    expect(bandChroma(first, card), 'Helix has a prism-pink name band').toBeGreaterThan(15);

    const left = Math.round(card.x + card.width * 0.1),
      right = Math.round(card.x + card.width * 0.9);
    const top = Math.round(card.y + card.height * 0.2),
      bottom = Math.round(card.y + card.height * 0.8);
    for (const face of ['Back', 'Front']) {
      await adb.shell(`input swipe ${left} ${top} ${left} ${bottom} 400`);
      await adb.shell(`input swipe ${right} ${bottom} ${right} ${top} 400`);
      await flip.tap();
      await expect(screen.getByText(face)).toBeVisible();
    }
    await screen.getByRole('button', 'Vesper').tap();
    await expect(screen.getByRole('heading', 'Vesper')).toBeVisible();
    expect(bandChroma(await shot(), card), 'Vesper has an umbra-purple name band').toBeLessThan(-15);
    const edgeDifference = async (x: number) => {
      await adb.shell(`input motionevent DOWN ${x} ${top}`);
      try {
        await new Promise((resolve) => setTimeout(resolve, 500));
        const held = await shot();
        return topEdge(held, card, stage.y * scale, 0.7) - topEdge(held, card, stage.y * scale, 0.3);
      } finally {
        await adb.shell(`input motionevent UP ${x} ${top}`);
      }
    };
    expect(await edgeDifference(left), 'left corner projects forward').toBeGreaterThan(card.width * 0.015);
    expect(await edgeDifference(right), 'right corner projects forward').toBeLessThan(-card.width * 0.015);
  },
);
