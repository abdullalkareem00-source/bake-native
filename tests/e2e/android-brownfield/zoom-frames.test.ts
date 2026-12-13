// zoom-frames.ts on synthetic frames: a cover-fitted zoom passes, a clipped image, a jump and a
// flash do not. node --test tests/e2e/android-brownfield/zoom-frames.test.ts
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { thumbnail, transition, zoomFrames } from './zoom-frames.ts';

const W = 180;
const H = 400;
const S = [12, 60, 56, 56];
const D = [0, 0, W, H];

/** A square photo: smooth colour ramps and a few bars, so a crop or a shift shows. */
const photo = (u, v) => [
  Math.round(255 * u),
  Math.round(255 * v),
  (Math.floor(u * 6) + Math.floor(v * 6)) % 2 ? 230 : 30,
];

/** A frame of background `bg` with `draw(x, y)` -> rgb | null painted over it. */
function frame(draw, bg = [240, 240, 240]) {
  const data = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const c = draw(x, y) ?? bg;
      data.set(c, (y * W + x) * 3);
    }
  return { width: W, height: H, stride: W * 3, data };
}

/** The photo cover-fitted into rect R (the natural zoom). */
const cover = ([rx, ry, rw, rh]) =>
  frame((x, y) => {
    if (x < rx || y < ry || x >= rx + rw || y >= ry + rh) return null;
    const a = rw / rh;
    const uw = a < 1 ? a : 1;
    const vh = a < 1 ? 1 : 1 / a;
    return photo(0.5 - uw / 2 + ((x - rx) / rw) * uw, 0.5 - vh / 2 + ((y - ry) / rh) * vh);
  });

/** The destination's full-size image cut by the moving rect R (not scaled). */
const clipped = ([rx, ry, rw, rh]) =>
  frame((x, y) => {
    if (x < rx || y < ry || x >= rx + rw || y >= ry + rh) return null;
    const a = W / H;
    return photo(0.5 - a / 2 + (x / W) * a, y / H);
  });

const at = (p) => S.map((v, k) => v + (D[k] - v) * p);
const ps = [0, 0.1, 0.3, 0.55, 0.75, 0.9, 0.97, 1, 1];
const thumb = thumbnail(cover(S), S);

test('a cover-fitted zoom is tracked from the cell to the screen', () => {
  const s = zoomFrames(
    ps.map((p) => cover(at(p))),
    { from: S, to: D, thumb },
  );
  for (const [i, p] of ps.entries()) assert.ok(Math.abs(s[i].p - p) < 0.03, `frame ${i}: p ${s[i].p}, want ${p}`);
  const t = transition(s, { opening: true });
  assert.ok(t.reachedEnd);
  assert.ok(t.between >= 4, `in-between frames ${t.between}`);
  assert.ok(t.maxError < 12, `max error ${t.maxError}`);
  assert.ok(t.backwards < 0.02);
});

test('the return shrinks back into the cell', () => {
  const back = [...ps].reverse();
  const t = transition(
    zoomFrames(
      back.map((p) => cover(at(p))),
      { from: S, to: D, thumb },
    ),
    { opening: false },
  );
  assert.ok(t.reachedEnd);
  assert.ok(t.between >= 4);
  assert.ok(t.maxError < 12);
});

test('an image clipped by the moving bounds instead of scaled does not match', () => {
  const s = zoomFrames(
    ps.map((p) => (p > 0 && p < 1 ? clipped(at(p)) : cover(at(p)))),
    { from: S, to: D, thumb },
  );
  assert.ok(transition(s, { opening: true }).maxError > 25);
});

test('a flash frame (all white) during the zoom does not match', () => {
  const frames = ps.map((p) => cover(at(p)));
  frames[3] = frame(() => [255, 255, 255]);
  assert.ok(transition(zoomFrames(frames, { from: S, to: D, thumb }), { opening: true }).maxError > 25);
});

test('a jump straight to the end shows no in-between frame', () => {
  const t = transition(
    zoomFrames(
      [0, 0, 1, 1].map((p) => cover(at(p))),
      { from: S, to: D, thumb },
    ),
    { opening: true },
  );
  assert.equal(t.between, 0);
});
