#!/usr/bin/env node
// SVG parity: every Lucide and Heroicons icon, and the chart fixtures (fixtures/*.svg),
// drawn by Chromium (the reference) and by bake-svg's shared rasterizer (`bake_svg::rasterize`:
// the pixels every native host blits; Windows draws them pixel for pixel), compared per image.
//
//   node tests/svg-parity/run.ts [--scales 1,2] [--only lucide,heroicons,fixtures] [--no-build]
//                                  [--raster <svg_raster exe>] [--strict]
//
// The native side is the bake-svg example `svg_raster` (cargo build --release -p bake-svg --example
// svg_raster --features text; run from a shell with the Rust toolchain, CARGO_TARGET_DIR is
// honoured). Images are composited on white and compared with the UI parity tolerances
// (tests/parity: a pixel differs when a channel differs by more than 12 and no pixel within 1
// device px of the other image matches it, nor the 3x3 box averages); an image passes when at
// most 0.1% of its pixels differ, or, for images under 1000 px, at most one (strict), and each
// set passes the UI parity document criteria (at most 0.1% of all its pixels differ, at most 4% of
// any image). Exit 1 when a set fails (with --strict: when any image fails).
//
// Writes .out/report.json and .out/summary.md, diff PNGs of failing images to .out/diff/.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const argv = process.argv.slice(2);
const value = (n: string, d?: string) => {
  const i = argv.indexOf(n);
  return i >= 0 ? argv[i + 1] : d;
};
const flag = (n) => argv.includes(n);
const scales = value('--scales', '1,2').split(',').map(Number);
const only = value('--only', 'lucide,heroicons,fixtures').split(',');
const out = join(here, '.out');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'raw'), { recursive: true });
mkdirSync(join(out, 'diff'), { recursive: true });
const log = (s) => process.stdout.write(s + '\n');

// Chromium as the UI parity runs it (tests/parity/lib/web-snap.ts).
const CHROMIUM = { args: ['--force-color-profile=srgb', '--disable-lcd-text', '--hide-scrollbars'] };
const COLOR = [0x1f, 0x29, 0x37]; // currentColor (#1f2937)
const TOL = { channel: 12, radius: 1, ratio: 0.001 };

// ------------------------------------------------------------------ images
const mod = (p) => join(here, 'node_modules', p);
const images = [];
if (only.includes('lucide')) {
  const dir = mod('lucide-static/icons');
  for (const f of readdirSync(dir)
    .filter((f) => f.endsWith('.svg'))
    .sort())
    images.push({ set: 'lucide', name: f.slice(0, -4), file: join(dir, f), w: 24, h: 24 });
}
if (only.includes('heroicons')) {
  for (const [sub, size] of [
    ['24/outline', 24],
    ['24/solid', 24],
    ['20/solid', 20],
    ['16/solid', 16],
  ]) {
    const dir = mod(`heroicons/${sub}`);
    for (const f of readdirSync(dir)
      .filter((f) => f.endsWith('.svg'))
      .sort())
      images.push({ set: `heroicons/${sub}`, name: f.slice(0, -4), file: join(dir, f), w: size, h: size });
  }
}
if (only.includes('fixtures')) {
  const dir = join(here, 'fixtures');
  for (const f of readdirSync(dir)
    .filter((f) => f.endsWith('.svg'))
    .sort()) {
    const m = readFileSync(join(dir, f), 'utf8').match(/<svg[^>]*\swidth="(\d+)"[^>]*\sheight="(\d+)"/);
    images.push({ set: 'fixtures', name: f.slice(0, -4), file: join(dir, f), w: Number(m[1]), h: Number(m[2]) });
  }
}
log(`▸ ${images.length} images × scales ${scales.join(', ')}`);

// ------------------------------------------------------------------ Chromium page layout
// Icons go in grid pages of PER icons, COLS a row, each in a CELL px cell inset by CELL_PAD;
// fixtures one per page at (0, 0).
const CELL_PAD = 4;
const PER = 600;
const COLS = 30;
const CELL = 24 + 2 * CELL_PAD;
// Chromium rasterizes the page in 256 device px tiles, each in its own device space.
const TILE = 256;
const iconIndex = new Map(images.filter((img) => img.set !== 'fixtures').map((img, k) => [img, k]));
// Chromium (159, software raster) draws an icon differently when its cell starts 200 device px
// into a tile at 2x (css x = 100 mod 128): measured Chromium against itself, `m2 2 20 20` with
// round caps at css x 868 and 740 differs from the same markup at 772, 804, 836 and 900 (cap
// and diagonal pixels, up to 24 levels), and no device origin reproduces it. Those columns stay
// empty, so every icon is compared at a position where Chromium's pixels are a function of the
// icon and its tile offset only.
const COL_X = [];
for (let c = 0; COL_X.length < COLS; c++) if (c % 4 !== 3) COL_X.push(c * CELL + CELL_PAD);
function cellPos(k) {
  const local = k % PER;
  return [COL_X[local % COLS], Math.floor(local / COLS) * CELL + CELL_PAD];
}
function cellOrigin(img, i, scale) {
  if (img.set === 'fixtures') return [0, 0];
  const [x, y] = cellPos(iconIndex.get(img));
  return [(x * scale) % TILE, (y * scale) % TILE];
}

// ------------------------------------------------------------------ native (bake-svg)
let raster = value('--raster');
if (!raster) {
  const target = process.env.CARGO_TARGET_DIR ?? join(repo, 'native/rust/target');
  raster = join(target, 'release/examples', process.platform === 'win32' ? 'svg_raster.exe' : 'svg_raster');
  if (!flag('--no-build')) {
    log('▸ cargo build --release -p bake-svg --example svg_raster --features text');
    execFileSync('cargo', ['build', '--release', '-p', 'bake-svg', '--example', 'svg_raster', '--features', 'text'], {
      cwd: join(repo, 'native/rust'),
      stdio: 'inherit',
    });
  }
}
if (!existsSync(raster)) throw new Error(`${raster} is missing (build it, or pass --raster)`);
const jobs = [];
// Skia rasterizes in device space: where a shape lands (the whole-pixel offset) changes its float
// rounding, and with it which pixels a curve covers or whether a stroke outline counts as convex
// (Chromium draws `m2 2 20 20` with a round cap differently at device (0, 0) and (8, 8)). Each
// icon is rasterized at the device position Chromium draws it at (`origin`, bake_svg::rasterize_at).
for (const s of scales)
  images.forEach((img, i) =>
    jobs.push({
      file: img.file,
      w: img.w,
      h: img.h,
      scale: s,
      color: [...COLOR.map((c) => c / 255), 1],
      origin: cellOrigin(img, i, s),
      out: join(out, 'raw', `${s}-${i}.rgba`),
    }),
  );
writeFileSync(join(out, 'jobs.json'), JSON.stringify(jobs));
const t0 = performance.now();
try {
  execFileSync(raster, [join(out, 'jobs.json')], { stdio: ['ignore', 'inherit', 'inherit'] });
} catch {
  log('  (some markup did not parse: counted as failures)');
}
log(`▸ native: ${jobs.length} rasters in ${((performance.now() - t0) / 1000).toFixed(1)} s`);

// ------------------------------------------------------------------ Chromium
async function chromiumCells(browser, scale) {
  const page = await browser.newPage({ deviceScaleFactor: scale, viewport: { width: 1200, height: 800 } });
  const cells = [];
  // Icons in grid pages; fixtures one per page (their own size).
  const icons = images.map((img, i) => ({ img, i })).filter(({ img }) => img.set !== 'fixtures');
  const per = PER;
  for (let start = 0; start < icons.length; start += per) {
    const batch = icons.slice(start, start + per);
    const cols = COLS;
    const cell = CELL;
    const html = batch
      .map(({ img }, k) => {
        const [x, y] = cellPos(start + k);
        return `<div style="position:absolute;left:${x}px;top:${y}px;width:${img.w}px;height:${img.h}px">${readFileSync(img.file, 'utf8').replace(/<!--[\s\S]*?-->/g, '')}</div>`;
      })
      .join('');
    const rows = Math.ceil(batch.length / cols);
    await page.setViewportSize({ width: COL_X[cols - 1] + cell, height: rows * cell });
    await page.setContent(
      `<!doctype html><html><head><style>html,body{margin:0;background:#fff;color:rgb(${COLOR.join(',')})}div>svg{display:block;width:100%;height:100%}</style></head><body>${html}</body></html>`,
    );
    const png = PNG.sync.read(await page.screenshot({ fullPage: true }));
    batch.forEach(({ img, i }, k) => {
      const [x, y] = cellPos(start + k);
      cells[i] = crop(png, x * scale, y * scale, img.w * scale, img.h * scale);
    });
  }
  for (const [i, img] of images.entries()) {
    if (img.set !== 'fixtures') continue;
    await page.setViewportSize({ width: img.w, height: img.h });
    const markup = readFileSync(img.file, 'utf8');
    await page.setContent(
      `<!doctype html><html><head><style>html,body{margin:0;background:#fff;color:rgb(${COLOR.join(',')})}svg{display:block}</style></head><body>${markup}</body></html>`,
    );
    cells[i] = PNG.sync.read(await page.screenshot({ clip: { x: 0, y: 0, width: img.w, height: img.h } }));
  }
  await page.close();
  return cells;
}

function crop(png, x, y, w, h) {
  const o = new PNG({ width: w, height: h });
  PNG.bitblt(png, o, x, y, w, h, 0, 0);
  return o;
}

// ------------------------------------------------------------------ compare
function nativeOnWhite(file, w, h) {
  const raw = readFileSync(file);
  const o = new PNG({ width: w, height: h });
  if (raw.length !== w * h * 4) {
    o.data.fill(0);
    return { png: o, ok: false };
  }
  for (let p = 0; p < w * h * 4; p += 4) {
    const a = raw[p + 3];
    for (let c = 0; c < 3; c++) o.data[p + c] = Math.min(255, raw[p + c] + Math.round(255 - a));
    o.data[p + 3] = 255;
  }
  return { png: o, ok: true };
}

function compare(a, b) {
  const { width: w, height: h } = a;
  const at = (img, x, y, c) => img.data[(y * w + x) * 4 + c];
  const close = (img1, x1, y1, img2, x2, y2) =>
    [0, 1, 2].every((c) => Math.abs(at(img1, x1, y1, c) - at(img2, x2, y2, c)) <= TOL.channel);
  const near = (img1, img2, x, y) => {
    for (let dy = -TOL.radius; dy <= TOL.radius; dy++)
      for (let dx = -TOL.radius; dx <= TOL.radius; dx++) {
        const X = x + dx,
          Y = y + dy;
        if (X >= 0 && Y >= 0 && X < w && Y < h && close(img1, x, y, img2, X, Y)) return true;
      }
    return false;
  };
  const box = (img, x, y, c) => {
    let s = 0,
      n = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx,
          Y = y + dy;
        if (X >= 0 && Y >= 0 && X < w && Y < h) {
          s += at(img, X, Y, c);
          n++;
        }
      }
    return s / n;
  };
  let raw = 0,
    differ = 0,
    max = 0;
  const diff = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = Math.max(...[0, 1, 2].map((c) => Math.abs(at(a, x, y, c) - at(b, x, y, c))));
      max = Math.max(max, d);
      const p = (y * w + x) * 4;
      diff.data[p] = diff.data[p + 1] = diff.data[p + 2] = 255 - Math.min(255, d * 2);
      diff.data[p + 3] = 255;
      if (d <= TOL.channel) continue;
      raw++;
      const blurred = [0, 1, 2].every((c) => Math.abs(box(a, x, y, c) - box(b, x, y, c)) <= TOL.channel);
      if ((near(a, b, x, y) && near(b, a, x, y)) || blurred) continue;
      differ++;
      diff.data[p] = 255;
      diff.data[p + 1] = 0;
      diff.data[p + 2] = 0;
    }
  const n = w * h;
  const pass = differ <= Math.max(n < 1000 ? 1 : 0, Math.floor(n * TOL.ratio));
  return { raw, differ, max, pass, diff };
}

// ------------------------------------------------------------------ run
const browser = await chromium.launch(CHROMIUM);
const results = [];
try {
  for (const scale of scales) {
    const t1 = performance.now();
    const cells = await chromiumCells(browser, scale);
    log(`▸ chromium @${scale}x: ${images.length} images in ${((performance.now() - t1) / 1000).toFixed(1)} s`);
    images.forEach((img, i) => {
      const w = img.w * scale,
        h = img.h * scale;
      const native = nativeOnWhite(join(out, 'raw', `${scale}-${i}.rgba`), w, h);
      const r = compare(native.png, cells[i]);
      const pass = native.ok && r.pass;
      results.push({
        set: img.set,
        name: img.name,
        scale,
        pixels: w * h,
        raw: r.raw,
        differ: r.differ,
        max: r.max,
        pass,
      });
      if (!pass || img.set === 'fixtures') {
        const tag = `${img.set.replace(/\//g, '-')}-${img.name}@${scale}x`;
        const strip = new PNG({ width: w * 3, height: h });
        PNG.bitblt(native.png, strip, 0, 0, w, h, 0, 0);
        PNG.bitblt(cells[i], strip, 0, 0, w, h, w, 0);
        PNG.bitblt(r.diff, strip, 0, 0, w, h, 2 * w, 0);
        writeFileSync(join(out, 'diff', `${tag}.png`), PNG.sync.write(strip));
      }
    });
  }
} finally {
  await browser.close();
}

// ------------------------------------------------------------------ report
const groups = new Map();
for (const r of results) {
  const key = `${r.set}@${r.scale}x`;
  const g = groups.get(key) ?? { images: 0, passed: 0, pixels: 0, raw: 0, differ: 0, max: 0, exact: 0, worst: 0 };
  g.images++;
  g.passed += r.pass ? 1 : 0;
  g.pixels += r.pixels;
  g.raw += r.raw;
  g.differ += r.differ;
  g.max = Math.max(g.max, r.max);
  g.exact += r.raw === 0 ? 1 : 0;
  g.worst = Math.max(g.worst, r.differ / r.pixels);
  groups.set(key, g);
}
const lines = [
  '| set | images | strict pass | identical (Δ≤12 everywhere) | pixels Δ>12 | differing after tolerance | worst image | max Δ | UI parity |',
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: |',
];
let uiFailed = 0;
for (const [k, g] of groups) {
  // tests/parity's document tolerances: maxDiffRatio 0.1% over the sheet, maxTileDiffRatio 4% per image (one icon is about one 32 px tile).
  g.ui = g.differ / g.pixels <= 0.001 && g.worst <= 0.04;
  uiFailed += g.ui ? 0 : 1;
  lines.push(
    `| ${k} | ${g.images} | ${g.passed} (${((100 * g.passed) / g.images).toFixed(1)}%) | ${g.exact} | ${((100 * g.raw) / g.pixels).toFixed(3)}% | ${((100 * g.differ) / g.pixels).toFixed(4)}% | ${(100 * g.worst).toFixed(2)}% | ${g.max} | ${g.ui ? 'pass' : 'FAIL'} |`,
  );
}
lines.push(
  '',
  'strict pass: at most 0.1% (or 1 px) of the image differs after tolerance. UI parity: tests/parity document criteria per set (≤ 0.1% of all pixels, ≤ 4% of any image).',
);
const failed = results.filter((r) => !r.pass);
if (failed.length) {
  lines.push(
    '',
    `Failing (${failed.length}):`,
    ...failed
      .slice(0, 60)
      .map((r) => `- ${r.set}/${r.name}@${r.scale}x: ${r.differ} px differ (${r.raw} over Δ12, max Δ ${r.max})`),
  );
}
const summary = lines.join('\n');
writeFileSync(join(out, 'summary.md'), summary + '\n');
writeFileSync(
  join(out, 'report.json'),
  JSON.stringify({ tolerances: TOL, groups: Object.fromEntries(groups), results }, null, 1),
);
log(summary);
// --strict: every image must pass on its own; otherwise the UI parity criteria per set.
process.exit((flag('--strict') ? failed.length : uiFailed) ? 1 : 0);
