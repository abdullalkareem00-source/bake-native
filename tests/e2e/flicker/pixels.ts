// Pixel diff for the flicker test: two screenshots of the same simulator (same size, same scale),
// one of the held snapshot and one right after adoption. Writes a diff image (changed pixels in
// red over a dimmed copy of the snapshot, plus the bounding box of the change) and returns the
// numbers the test asserts on.
import { readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';

/**
 * @param {string} a path of the first PNG
 * @param {string} b path of the second PNG
 * @param {{ threshold?: number, maskTop?: number, diffPath?: string }} [opts]
 *   threshold: a pixel differs when any channel differs by more than this (0..255)
 *   maskTop:   rows at the top to ignore (the status bar)
 */
export function diffPNG(a, b, opts = {}) {
  const threshold = opts.threshold ?? 16;
  const maskTop = opts.maskTop ?? 0;
  // Rects [x, y, w, h] (pixels) left out: native views' boxes (their pixels are the platform's).
  const masks = opts.masks ?? [];
  const masked = (x, y) => masks.some(([mx, my, mw, mh]) => x >= mx && x < mx + mw && y >= my && y < my + mh);
  const A = PNG.sync.read(readFileSync(a));
  const B = PNG.sync.read(readFileSync(b));
  if (A.width !== B.width || A.height !== B.height) {
    return {
      width: A.width,
      height: A.height,
      compared: 0,
      changed: Infinity,
      ratio: 1,
      box: null,
      sizeMismatch: `${A.width}x${A.height} vs ${B.width}x${B.height}`,
    };
  }
  const { width, height } = A;
  const out = new PNG({ width, height });
  let changed = 0;
  let box = null;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const d = Math.max(
        Math.abs(A.data[i] - B.data[i]),
        Math.abs(A.data[i + 1] - B.data[i + 1]),
        Math.abs(A.data[i + 2] - B.data[i + 2]),
      );
      const hit = y >= maskTop && d > threshold && !masked(x, y);
      if (hit) {
        changed++;
        if (!box) box = { x0: x, y0: y, x1: x, y1: y };
        else {
          box.x0 = Math.min(box.x0, x);
          box.y0 = Math.min(box.y0, y);
          box.x1 = Math.max(box.x1, x);
          box.y1 = Math.max(box.y1, y);
        }
        out.data[i] = 255;
        out.data[i + 1] = 0;
        out.data[i + 2] = 0;
        out.data[i + 3] = 255;
      } else {
        const g = (A.data[i] * 0.3 + A.data[i + 1] * 0.59 + A.data[i + 2] * 0.11) * 0.35 + 160;
        out.data[i] = out.data[i + 1] = out.data[i + 2] = Math.min(255, g);
        out.data[i + 3] = 255;
      }
    }
  }
  if (box) {
    // Outline the changed region so a 3-pixel change is still easy to find.
    const put = (x, y) => {
      if (x >= 0 && y >= 0 && x < width && y < height) {
        const i = (y * width + x) * 4;
        out.data[i] = 0;
        out.data[i + 1] = 120;
        out.data[i + 2] = 255;
      }
    };
    for (let t = 0; t < 4; t++) {
      for (let x = box.x0 - 8; x <= box.x1 + 8; x++) {
        put(x, box.y0 - 8 - t);
        put(x, box.y1 + 8 + t);
      }
      for (let y = box.y0 - 8; y <= box.y1 + 8; y++) {
        put(box.x0 - 8 - t, y);
        put(box.x1 + 8 + t, y);
      }
    }
  }
  if (opts.diffPath) writeFileSync(opts.diffPath, PNG.sync.write(out));
  const compared = width * (height - maskTop);
  return { width, height, compared, changed, ratio: changed / compared, box };
}

/**
 * Whether a capture shows nothing: one color (within `tolerance` per channel) over at least
 * `share` of its pixels below `maskTop`. An unlit display (iPhone Duo's other panel) captures
 * all black, and two such captures diff to 0, so a blank capture must fail the comparison it
 * would otherwise pass. A real screen always has some text or chrome on it.
 * @returns {{ blank: boolean, color: string, share: number }}
 */
export function blankPNG(path, { maskTop = 0, tolerance = 4, share = 0.999 } = {}) {
  const P = PNG.sync.read(readFileSync(path));
  const at = (i) => [P.data[i], P.data[i + 1], P.data[i + 2]];
  const ref = at((maskTop * P.width + (P.width >> 1)) * 4);
  let same = 0;
  let total = 0;
  for (let y = maskTop; y < P.height; y += 2) {
    for (let x = 0; x < P.width; x += 2) {
      const c = at((y * P.width + x) * 4);
      total++;
      if (
        Math.abs(c[0] - ref[0]) <= tolerance &&
        Math.abs(c[1] - ref[1]) <= tolerance &&
        Math.abs(c[2] - ref[2]) <= tolerance
      )
        same++;
    }
  }
  const s = total ? same / total : 1;
  return { blank: s >= share, color: `#${ref.map((v) => v.toString(16).padStart(2, '0')).join('')}`, share: s };
}

// `node pixels.ts --selftest`: identical images diff to 0, a changed block is found and boxed.
if (
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop()) &&
  process.argv.includes('--selftest')
) {
  const { mkdtempSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'pixels-'));
  const img = (paint) => {
    const p = new PNG({ width: 40, height: 40 });
    for (let i = 0; i < p.data.length; i += 4) {
      p.data[i] = p.data[i + 1] = p.data[i + 2] = 200;
      p.data[i + 3] = 255;
    }
    paint(p);
    return p;
  };
  const a = join(dir, 'a.png'),
    b = join(dir, 'b.png'),
    c = join(dir, 'c.png');
  writeFileSync(a, PNG.sync.write(img(() => {})));
  writeFileSync(b, PNG.sync.write(img(() => {})));
  writeFileSync(
    c,
    PNG.sync.write(
      img((p) => {
        for (let y = 10; y < 14; y++) for (let x = 20; x < 25; x++) p.data[(y * 40 + x) * 4] = 0;
      }),
    ),
  );
  const same = diffPNG(a, b);
  const diff = diffPNG(a, c, { diffPath: join(dir, 'd.png') });
  // Blank: a flat image is; one with a 20 px mark (1.25%) is not; the mark under maskTop is ignored.
  const flat = blankPNG(a),
    marked = blankPNG(c),
    maskedMark = blankPNG(c, { maskTop: 14 });
  const ok =
    same.changed === 0 &&
    diff.changed === 20 &&
    diff.box.x0 === 20 &&
    diff.box.y1 === 13 &&
    diffPNG(a, c, { maskTop: 14 }).changed === 0 &&
    flat.blank &&
    flat.color === '#c8c8c8' &&
    !marked.blank &&
    maskedMark.blank;
  console.log(
    ok ? 'pixels selftest ok' : `pixels selftest FAILED ${JSON.stringify({ same, diff, flat, marked, maskedMark })}`,
  );
  process.exit(ok ? 0 : 1);
}
