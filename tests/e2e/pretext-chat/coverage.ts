// How much of examples/pretext's 10k chat is drawn: the empty bands of its scroll container in a
// capture of the screen (pretext-chat/scroll.e2e.ts).
import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';

/** The list is the prefix sum of 10,000 message heights; nothing else on the screen is this tall. */
const LIST_MIN_HEIGHT = 100000;

/**
 * The chat's scroll container in a layout dump (`nodes` with `path`, `rect` [x, y, w, h] in CSS
 * px): the parent of the list, the one node taller than LIST_MIN_HEIGHT. Null when it is not there.
 */
export function chatScrollRect(nodes) {
  const list = nodes.find((n) => n.tag !== '#text' && (n.rect?.[3] ?? 0) > LIST_MIN_HEIGHT);
  if (!list) return null;
  const parent = list.path.includes('/') ? list.path.slice(0, list.path.lastIndexOf('/')) : null;
  return nodes.find((n) => n.path === parent)?.rect ?? null;
}

/**
 * The empty bands of `rect` (CSS px) in a capture at `scale`, where (0, 0) of the capture is the
 * dump's (0, 0). A pixel row of the container is empty when every pixel from `inset` px past its
 * left edge to `inset` px before its right edge is the color of the container's left edge in that
 * row (the rows are inset 16 px, so the edge shows the page). Returns the empty bands as
 * [top, bottom] in CSS px from the container's top, and the longest.
 */
export function emptyBands(png, rect, scale, { inset = 16, tolerance = 6 } = {}) {
  const img = typeof png === 'string' ? PNG.sync.read(readFileSync(png)) : png;
  const [x, y, w, h] = rect;
  const x0 = Math.round((x + inset) * scale),
    x1 = Math.round((x + w - inset) * scale);
  const edge = Math.round((x + inset / 4) * scale);
  const y0 = Math.max(0, Math.round(y * scale)),
    y1 = Math.min(img.height, Math.round((y + h) * scale));
  const at = (px, py) => (py * img.width + px) * 4;
  const bands = [];
  let start = -1;
  for (let py = y0; py < y1; py++) {
    const e = at(edge, py);
    let drawn = false;
    for (let px = x0; px < x1 && !drawn; px++) {
      const i = at(px, py);
      for (let c = 0; c < 3; c++) {
        if (Math.abs(img.data[i + c] - img.data[e + c]) > tolerance) {
          drawn = true;
          break;
        }
      }
    }
    if (!drawn && start < 0) start = py;
    if ((drawn || py === y1 - 1) && start >= 0) {
      const end = drawn ? py : py + 1;
      bands.push([(start - y0) / scale, (end - y0) / scale]);
      start = -1;
    }
  }
  const longest = bands.reduce((m, [a, b]) => Math.max(m, b - a), 0);
  return { bands, longest, height: (y1 - y0) / scale };
}
