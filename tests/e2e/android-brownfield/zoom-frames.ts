// The zoom (shared element) transition between two Activities, by the OS frames
// (screen-frames.ts): where the photo is drawn in each frame and whether it is the photo at all.
//
// A zoom moves the image from the source cell's rect S to the destination's rect D, both screen
// pixels. The platform's ChangeBounds moves the four edges by one interpolated fraction, so each
// frame shows the image in R(p) = S + p (D - S) for one p in [0, 1]. The image is drawn
// `object-fit: cover` at both ends, and the platform way (ImageView's centerCrop under
// ChangeImageTransform) keeps it cover-fitted in every frame between them.
//
//   zoomFrames(frames, { from, to, thumb })   one { p, error } per frame: the best p and the mean
//                                             RGB error of the cover-fitted thumbnail there
//   thumbnail(frame, rect)                    the source cell's pixels (the whole photo: the
//                                             gallery's photos are square, so the cell shows it all)
//   transition(samples, { opening })          one way's frames and what a natural zoom must hold
//   zoomCycle(samples)                        the open, then the return after it
//
// A frame whose image is clipped instead of scaled (the full-size bitmap cut by the moving
// bounds), a jump to the end, an empty frame or a flash matches no R(p): its error is high.

/** The mean RGB of a frame over the square of radius `r` around (x, y) (clamped). */
function patch(f, x, y, r) {
  const sum = [0, 0, 0];
  let n = 0;
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      const c = px(f, x + dx, y + dy);
      sum[0] += c[0];
      sum[1] += c[1];
      sum[2] += c[2];
      n++;
    }
  return sum.map((v) => v / n);
}

/** RGB at (x, y) of a frame (clamped). */
function px(f, x, y) {
  const xi = Math.min(f.width - 1, Math.max(0, Math.round(x)));
  const yi = Math.min(f.height - 1, Math.max(0, Math.round(y)));
  const i = yi * f.stride + xi * 3;
  return [f.data[i], f.data[i + 1], f.data[i + 2]];
}

/** The cell's pixels, as an RGB sampler over [0, 1]² (its own copy, independent of the frame). */
export function thumbnail(f, [x, y, w, h], n = 64) {
  const data = new Uint8Array(n * n * 3);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const c = px(f, x + ((i + 0.5) * w) / n, y + ((j + 0.5) * h) / n);
      data.set(c, (j * n + i) * 3);
    }
  // Bilinear: the destination shows the photo several times larger than the cell.
  const at = (u, v) => {
    const fx = Math.min(n - 1, Math.max(0, u * n - 0.5));
    const fy = Math.min(n - 1, Math.max(0, v * n - 0.5));
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const i1 = Math.min(n - 1, i + 1);
    const j1 = Math.min(n - 1, j + 1);
    const tx = fx - i;
    const ty = fy - j;
    const c = (a, b) => (b * n + a) * 3;
    return [0, 1, 2].map(
      (ch) =>
        (data[c(i, j) + ch] * (1 - tx) + data[c(i1, j) + ch] * tx) * (1 - ty) +
        (data[c(i, j1) + ch] * (1 - tx) + data[c(i1, j1) + ch] * tx) * ty,
    );
  };
  return { n, data, at, aspect: w / h };
}

const lerp = (a, b, t) => a + (b - a) * t;
const rectAt = (S, D, p) => S.map((v, k) => lerp(v, D[k], p));

/**
 * Mean RGB error between frame `f` inside rect R and the thumbnail cover-fitted into R. Samples
 * the upper part of R only (the destination's caption overlay fades in over its lower part) and
 * keeps off the edges (rounding, a 1 px border). The frame is averaged over a patch that grows
 * with R: the thumbnail has the cell's detail only, the screen-sized photo far more.
 */
function coverError(f, R, thumb, grid = 14) {
  const [x, y, w, h] = R;
  if (w < 4 || h < 4) return Infinity;
  // Cover: the photo (aspect `thumb.aspect`) scaled to cover R, centred; the visible part in the
  // photo's own [0, 1]² coordinates.
  const a = w / h;
  const uw = a < thumb.aspect ? a / thumb.aspect : 1;
  const vh = a < thumb.aspect ? 1 : thumb.aspect / a;
  const r = Math.max(0, Math.round(Math.min(w, h) / thumb.n / 2));
  let sum = 0;
  let n = 0;
  for (let j = 0; j < grid; j++)
    for (let i = 0; i < grid; i++) {
      const s = 0.1 + (0.8 * (i + 0.5)) / grid;
      const t = 0.12 + (0.48 * (j + 0.5)) / grid;
      const got = patch(f, x + s * w, y + t * h, r);
      const want = thumb.at(0.5 - uw / 2 + s * uw, 0.5 - vh / 2 + t * vh);
      sum += Math.abs(got[0] - want[0]) + Math.abs(got[1] - want[1]) + Math.abs(got[2] - want[2]);
      n++;
    }
  return sum / n / 3;
}

/**
 * For each frame: the p whose R(p) the cover-fitted thumbnail matches best, and its error.
 * `from` and `to` are [x, y, w, h] in the frames' pixels.
 */
export function zoomFrames(frames, { from, to, thumb, steps = 100 }) {
  return frames.map((f) => {
    let best = { p: NaN, error: Infinity };
    for (let k = 0; k <= steps; k++) {
      const p = k / steps;
      const error = coverError(f, rectAt(from, to, p), thumb);
      if (error < best.error) best = { p, error };
    }
    // Refine around the coarse best.
    const lo = Math.max(0, best.p - 1 / steps);
    for (let k = 0; k <= 20; k++) {
      const p = lo + ((2 / steps) * k) / 20;
      if (p > 1) break;
      const error = coverError(f, rectAt(from, to, p), thumb);
      if (error < best.error) best = { p, error };
    }
    return { at: f.at, p: Math.round(best.p * 1000) / 1000, error: Math.round(best.error * 10) / 10 };
  });
}

/**
 * The transition's frames among `samples` (zoomFrames of the frames from the tap or the back on):
 * from the first that left the start (p past `edge`) to the first that reached the end. Returns
 * { frames, between, steps, maxError, backwards, reachedEnd }:
 *   between     frames strictly inside (edge < p < 1 - edge): the in-between sizes shown
 *   maxError    the worst cover error over the transition: a frame that does not show the photo
 *               cover-fitted at one R(p) (clipped, stretched, missing, a flash)
 *   backwards   the largest step against the direction (a jump back)
 */
export function transition(samples, { opening, edge = 0.04 }) {
  const q = samples.map((s) => ({ ...s, d: opening ? s.p : 1 - s.p }));
  const start = q.findIndex((s) => s.d > edge);
  if (start < 0) return { frames: [], between: 0, maxError: Infinity, backwards: 0, reachedEnd: false, endIndex: -1 };
  let end = q.findIndex((s, i) => i >= start && s.d >= 1 - edge);
  const reachedEnd = end >= 0;
  if (!reachedEnd) end = q.length - 1;
  const frames = q.slice(Math.max(0, start - 1), end + 1);
  let backwards = 0;
  for (let i = 1; i < frames.length; i++) backwards = Math.max(backwards, frames[i - 1].d - frames[i].d);
  return {
    frames,
    between: frames.filter((s) => s.d > edge && s.d < 1 - edge).length,
    maxError: Math.max(...frames.map((s) => s.error)),
    backwards: Math.round(backwards * 1000) / 1000,
    reachedEnd,
    endIndex: end,
  };
}

/**
 * A recorded open and back (zoomFrames of every frame from the tap on): the open is the first
 * transition from the cell to the screen, the return the first one back after it. Split by what
 * the frames show, not by their arrival times (screenrecord delivers them late, unevenly).
 */
export function zoomCycle(samples) {
  const open = transition(samples, { opening: true });
  const rest = open.reachedEnd ? samples.slice(open.endIndex + 1) : [];
  // The return starts from the screen: skip the frames that still show it.
  const back = transition(rest, { opening: false });
  return { open, back };
}
