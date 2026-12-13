import assert from 'node:assert/strict';
import { test } from 'vitest';
import { PNG } from 'pngjs';
import { chatScrollRect, emptyBands } from './coverage.ts';

/** A 100x200 capture at scale 1 on the chat's beige page (--bg) with bubbles at the given
 *  [top, bottom]s, alternately received (--recv, 16 levels darker) and sent (blue). */
function capture(bubbles) {
  const img = new PNG({ width: 100, height: 200 });
  for (let y = 0; y < 200; y++) {
    for (let x = 0; x < 100; x++) {
      const i = (y * 100 + x) * 4;
      const k = bubbles.findIndex(([a, b]) => y >= a && y < b);
      const bubble = x >= 20 && x < 70 && k >= 0;
      img.data.set(!bubble ? [246, 243, 236, 255] : k % 2 ? [47, 111, 236, 255] : [235, 230, 220, 255], i);
    }
  }
  return img;
}

test('a chat filled with rows and their gaps has no band longer than a gap', () => {
  const rows = Array.from({ length: 8 }, (_, k) => [k * 25, k * 25 + 19]);
  const r = emptyBands(capture(rows), [0, 0, 100, 200], 1);
  assert.equal(r.longest, 6);
});

test('rows missing in the middle of the chat make one long band', () => {
  const r = emptyBands(
    capture([
      [0, 40],
      [150, 200],
    ]),
    [0, 0, 100, 200],
    1,
  );
  assert.deepEqual(r.bands, [[40, 150]]);
  assert.equal(r.longest, 110);
});

test('the band reaches the container end when the rows stop early', () => {
  const r = emptyBands(capture([[0, 60]]), [0, 20, 100, 180], 1);
  assert.deepEqual(r.bands, [[40, 180]]);
});

test('the chat scroll container is the parent of the list taller than 100,000 px', () => {
  const nodes = [
    { path: '0', tag: 'main', rect: [0, 0, 400, 800] },
    { path: '0/1/0/1', tag: 'div', rect: [0, 300, 400, 500] },
    { path: '0/1/0/1/0', tag: 'div', rect: [0, 308, 400, 629762] },
  ];
  assert.deepEqual(chatScrollRect(nodes), [0, 300, 400, 500]);
  assert.equal(chatScrollRect(nodes.slice(0, 2)), null);
});
