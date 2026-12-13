#!/usr/bin/env node
// Cross-target check: e2e compares each target only with its own baseline, so this compares the
// web and iOS screenshots of the same step with each other.
//   node cross-compare.ts [--dir tests/counter.e2e.ts-snapshots] [--steps counter-0,counter-1]
// Both images are at point size (e2e stores device screenshots at 1x). The iOS scroll view
// excludes system chrome. Older full-screen captures are aligned vertically and HUD mask pixels
// (#ff00ff) are excluded. The parity classifier (tests/parity/lib/compare.ts) runs with the
// tolerances below. Exit 1 on failure.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { comparePixels, DEFAULTS } from '../parity/lib/compare.ts';

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (n, d) => {
  const i = argv.indexOf(n);
  return i >= 0 ? argv[i + 1] : d;
};
const dir = join(here, opt('--dir', 'tests/counter.e2e.ts-snapshots'));
const steps = opt('--steps', 'counter-0,counter-1').split(',');
const os = opt('--os', process.platform);
const out = join(here, '.out/cross');
mkdirSync(out, { recursive: true });

// 1x device screenshots (e2e stores them at point size) → AA noise is relatively larger than in
// layer 1 (3x). Measured on iPhone 17 Pro Max (iOS 26.5) vs Playwright WebKit 27.2: noise
// ≤ 0.45% of pixels, worst 32pt tile 13.3% (the 48pt "octane" title, sub-point offset).
const TOL = {
  ...DEFAULTS,
  channelThreshold: 16,
  neighborRadius: 1,
  blurRadius: 1,
  tileSize: 32,
  maxDiffRatio: Number(opt('--max-diff', 0.006)),
  maxTileDiffRatio: Number(opt('--max-tile', 0.18)),
};
const MAX_TOP = 220; // pt: status bar + navigation bar are well under this
// Older full-screen captures on an iPhone 17 Pro Max can use --chrome-top 116 (62 + 54).
const CHROME_TOP = Number(opt('--chrome-top', 0));

const read = (f) => PNG.sync.read(readFileSync(f));
const isMask = (p, i) => p.data[i] === 255 && p.data[i + 1] === 0 && p.data[i + 2] === 255;

function rows(img, y0, y1) {
  const o = new PNG({ width: img.width, height: y1 - y0 });
  img.data.copy(o.data, 0, y0 * img.width * 4, y1 * img.width * 4);
  return o;
}

/** Vertical offset of the web image inside the iOS image (least mean channel difference). */
function align(web, ios) {
  let best = { dy: 0, err: Infinity };
  const h = Math.min(web.height, ios.height) - MAX_TOP;
  for (let dy = 0; dy <= MAX_TOP; dy++) {
    let err = 0,
      n = 0;
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < web.width; x += 2) {
        const i = ((y + dy) * ios.width + x) * 4,
          j = (y * web.width + x) * 4;
        if (isMask(ios, i)) continue;
        err +=
          Math.abs(ios.data[i] - web.data[j]) +
          Math.abs(ios.data[i + 1] - web.data[j + 1]) +
          Math.abs(ios.data[i + 2] - web.data[j + 2]);
        n++;
      }
    }
    if (n && err / n < best.err) best = { dy, err: err / n };
  }
  return best;
}

// --selftest: the same comparison with regressions painted into the web image, placed relative
// to the content (the 40pt band with the most ink): that band 2pt lower, that band erased
// (missing / re-wrapped text), and a 340×20pt region with a wrong colour (Δ20 green). Each must
// fail while the original passes. At 1x a 2pt shift of small body text stays near the noise
// floor; the precise geometry check is layer 1 (tests/parity, 3x).
const MUTATIONS = [
  {
    name: 'densest-band-down-2pt',
    apply: (img) => {
      const y = densest(img);
      shiftRows(img, y, y + 40, 2);
    },
  },
  {
    name: 'densest-band-erased',
    apply: (img) => {
      const y = densest(img);
      erase(img, y, y + 40);
    },
  },
  { name: 'wrong-color-region', apply: (img) => tint(img, [50, Math.round(img.height * 0.55), 340, 20], -20) },
];
const ink = (img, y) => {
  let n = 0;
  for (let x = 0; x < img.width; x++) {
    const i = (y * img.width + x) * 4;
    if (
      Math.abs(img.data[i] - img.data[y * img.width * 4]) +
        Math.abs(img.data[i + 1] - img.data[y * img.width * 4 + 1]) >
      60
    )
      n++;
  }
  return n;
};
function densest(img) {
  let best = 0,
    at = 0;
  for (let y = 0; y + 42 < img.height; y += 4) {
    let s = 0;
    for (let k = 0; k < 40; k++) s += ink(img, y + k);
    if (s > best) {
      best = s;
      at = y;
    }
  }
  return at;
}
function shiftRows(img, y0, y1, d) {
  const w = img.width * 4,
    copy = Buffer.from(img.data);
  for (let y = y0 + d; y < y1 + d; y++) copy.copy(img.data, y * w, (y - d) * w, (y - d + 1) * w);
}
function erase(img, y0, y1) {
  for (let y = y0; y < y1; y++)
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4,
        j = y * img.width * 4;
      img.data[i] = img.data[j];
      img.data[i + 1] = img.data[j + 1];
      img.data[i + 2] = img.data[j + 2];
    }
}
function tint(img, [x, y, w, h], d) {
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) {
      const i = (yy * img.width + xx) * 4;
      img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + d));
    }
}
const selftest = argv.includes('--selftest');

let failed = 0;
const report = [];
for (const step of selftest ? [steps[0], ...MUTATIONS.map((m) => `${steps[0]}+${m.name}`)] : steps) {
  const [base, mutation] = step.split('+');
  const web = read(join(dir, `${base}-web-${os}.png`)),
    ios = read(join(dir, `${base}-ios-${os}.png`));
  if (web.width !== ios.width) throw new Error(`${step}: widths differ (${web.width} vs ${ios.width})`);
  const { dy, err } = align(web, ios);
  const h = Math.min(web.height, ios.height - dy);
  const iosCrop = rows(ios, dy, dy + h),
    webCrop = rows(web, 0, h);
  // Masked iOS pixels (HUD) → one mask rect (bounding box), excluded from the ratios.
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < iosCrop.width; x++) {
      if (isMask(iosCrop, (y * iosCrop.width + x) * 4)) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
  const masks = x1 >= 0 ? [{ id: 'hud', rect: [x0, y0, x1 - x0 + 1, y1 - y0 + 1] }] : [];
  if (CHROME_TOP > dy) masks.push({ id: 'navigation bar', rect: [0, 0, iosCrop.width, CHROME_TOP - dy] });
  const f = (n) => join(out, `${step}-${n}.png`);
  writeFileSync(f('ios'), PNG.sync.write(iosCrop));
  if (mutation) MUTATIONS.find((m) => m.name === mutation).apply(webCrop);
  writeFileSync(f('web'), PNG.sync.write(webCrop));
  const p = comparePixels(f('ios'), f('web'), f('diff'), 1, TOL, masks);
  const asExpected = mutation ? !p.ok : p.ok;
  if (!asExpected) failed++;
  const verdict = mutation ? (p.ok ? '✗ NOT CAUGHT' : '✓ caught') : p.ok ? '✓ pass' : '✗ FAIL';
  const line =
    `${verdict}  ${step}: iOS content top ${dy}pt (align err ${err.toFixed(2)}), compared ${webCrop.width}×${h}pt, ` +
    `diff ${(p.diffRatio * 100).toFixed(3)}% (${p.diffPixels} px, max ${+(TOL.maxDiffRatio * 100).toFixed(2)}%), worst tile ${(p.worstTile.ratio * 100).toFixed(2)}% ` +
    `@${p.worstTile.x},${p.worstTile.y} (max ${+(TOL.maxTileDiffRatio * 100).toFixed(2)}%), aa ${(p.aaRatio * 100).toFixed(2)}%, masked ${p.masked} px`;
  console.log(line);
  report.push({ step, contentTop: dy, alignError: err, ...p });
}
writeFileSync(join(out, 'report.json'), JSON.stringify({ tolerances: TOL, report }, null, 2));
console.log(`diff images: ${join('tests/e2e/.out/cross')}`);
process.exit(failed ? 1 : 0);
