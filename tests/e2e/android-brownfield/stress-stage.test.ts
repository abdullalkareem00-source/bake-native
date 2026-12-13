import assert from 'node:assert/strict';
import { test } from 'vitest';
import { stressStage } from './screen-frames.ts';

const width = 120,
  height = 220,
  stride = width * 3;
const bounds = [16, 48, 88, 128];

function frame(at, coveredWidth, tiled) {
  const data = Buffer.alloc(stride * height);
  function fill(x, y, w, h, rgb) {
    for (let row = y; row < y + h; row++)
      for (let col = x; col < x + w; col++) {
        data.set(rgb, row * stride + col * 3);
      }
  }
  fill(0, 0, width, height, [5, 5, 8]);
  fill(bounds[0], bounds[1], coveredWidth, bounds[3], [8, 9, 14]);
  if (tiled)
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 4; col++) {
        fill(bounds[0] + col * 22 + 6, bounds[1] + row * 32 + 8, 5, 5, [184, 48, 198]);
      }
  return { at, width, height, stride, data };
}

test('Stress Views distinguishes a tile-free destination frame from catalog slide frames', () => {
  const moving = frame(20, 40, false);
  const empty = frame(30, bounds[2], false);
  const ready = frame(40, bounds[2], true);
  const late = stressStage([moving, empty, ready], 10);
  assert.deepEqual(late.bounds, bounds);
  assert.equal(late.firstStage.index, 1);
  assert.equal(late.firstStage.tileCells, 0);
  assert.equal(late.firstDistributed.index, 2);
  assert.equal(late.tileFreeFrames, 1);

  const immediate = stressStage([moving, ready], 10);
  assert.deepEqual(immediate.firstStage, immediate.firstDistributed);
  assert.equal(immediate.firstStage.tileCells, 16);
  assert.equal(immediate.tileFreeFrames, 0);
});
