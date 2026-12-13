// Glyph ink probe (Windows glyph ink follow-up): the same sample lines drawn by Chromium and by the
// Windows text path (`bake-text-windows` example `ink_probe`, Direct2D), one line per foreground /
// background pair; prints native ink / Chromium ink and the vertical ink offset per line.
//
//   node parity5/ink-probe.ts <out dir> [--native <ink_probe.exe>] [--params "g c gc" ...]
//     [--chromium shell,headed,chrome]
//
// shell: Playwright's headless shell with web.ts's flags (the parity5 reference); headed:
// Playwright's Chromium in a window; chrome: the installed Google Chrome in a window.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import { chromiumArgs } from './web.ts';

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const out = resolve(argv[0] ?? 'ink-probe');
const opt = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const many = (name) => argv.flatMap((a, i) => (a === name ? [argv[i + 1]] : []));
mkdirSync(out, { recursive: true });

const gray = ['#000000', '#333333', '#666666', '#999999', '#cccccc', '#ffffff'];
const rows = [
  ...gray.filter((c) => c !== '#ffffff').map((c) => [c, '#ffffff']),
  ...gray.filter((c) => c !== '#000000').map((c) => [c, '#000000']),
  ['#1c2027', '#ffffff'],
  ['#5b6470', '#ffffff'],
  ['#e6e8eb', '#16181d'],
  ['#9aa1ab', '#16181d'],
  ['#ffffff', '#2563eb'],
  ['#ffffff', '#16a34a'],
  ['#2563eb', '#ffffff'],
  ['#ff5d72', '#472f3a'],
  ['#d81f38', '#fbe9eb'],
  ['#99a1b3', '#292d35'],
  ['#f4eee8', '#292d35'],
  // #rrggbbaa: the text in an element with `opacity: aa / 255` (native: the colour's alpha).
  ['#f4eee873', '#292d35'],
  ['#99a1b373', '#292d35'],
  ['#1c202773', '#ffffff'],
];
const size = Number(opt('--size') ?? 14);
const letterSpacing = Number(opt('--letter-spacing') ?? 0);
const probe = {
  width: 420,
  row_height: size === 14 ? 20 : Math.ceil(size * 1.5),
  size,
  letter_spacing: letterSpacing,
  text: opt('--text') ?? 'Settings Overview 0123 quick brown fox',
  rows,
};
writeFileSync(join(out, 'rows.json'), JSON.stringify(probe));

const font = pathToFileURL(join(here, 'fonts/BakeParitySans-Regular.ttf')).href;
const html = `<!doctype html><style>
@font-face { font-family: 'Bake Parity Sans'; src: url('${font}'); }
html, body { margin: 0; }
div { font: ${probe.size}px 'Bake Parity Sans'; height: ${probe.row_height}px; line-height: ${probe.row_height}px; padding-left: 8px; white-space: pre; letter-spacing: ${probe.letter_spacing}px; }
</style>${rows.map(([fg, bg]) => `<div style="background:${bg}"><span style="color:${fg.slice(0, 7)};opacity:${fg.length > 7 ? parseInt(fg.slice(7), 16) / 255 : 1}">${probe.text}</span></div>`).join('')}`;
writeFileSync(join(out, 'probe.html'), html);

const shots = {};
const kinds = (opt('--chromium') ?? 'shell').split(',');
// none: the Chromium captures of an earlier run in <out dir>.
if (kinds[0] === 'none')
  for (const k of ['shell', 'headed', 'chrome']) {
    const f = join(out, `chromium-${k}.png`);
    if (existsSync(f)) shots[k] = f;
  }
for (const kind of kinds[0] === 'none' ? [] : kinds) {
  const launch = { args: chromiumArgs(1) };
  if (kind === 'headed') launch.headless = false;
  if (kind === 'chrome') Object.assign(launch, { headless: false, channel: 'chrome' });
  const browser = await chromium.launch(launch);
  const page = await browser.newPage({
    viewport: { width: probe.width, height: rows.length * probe.row_height },
    deviceScaleFactor: 1,
  });
  await page.goto(pathToFileURL(join(out, 'probe.html')).href);
  await page.evaluate(() => document.fonts.ready);
  const file = join(out, `chromium-${kind}.png`);
  await page.screenshot({ path: file });
  shots[kind] = file;
  console.log(`${kind}: ${browser.version()}`);
  await browser.close();
}

const natives = {};
const exe = opt('--native');
if (exe) {
  for (const p of ['default', ...many('--params')]) {
    const file = join(out, `native-${p.replace(/ /g, '_')}.png`);
    execFileSync(exe, [file, join(out, 'rows.json'), ...(p === 'default' ? [] : p.split(' '))], { stdio: 'inherit' });
    natives[p] = file;
  }
}

const read = (f) => PNG.sync.read(readFileSync(f));
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const alpha = (h) => (h.length > 7 ? parseInt(h.slice(7), 16) / 255 : 1);
/** Per row: total coverage and its centroid y (row-relative). */
function ink(img) {
  return rows.map(([fg, bg], k) => {
    const b = rgb(bg),
      f = rgb(fg).map((v, c) => b[c] + (v - b[c]) * alpha(fg));
    let sum = 0,
      ys = 0;
    for (let y = k * probe.row_height; y < (k + 1) * probe.row_height; y++)
      for (let x = 0; x < img.width; x++) {
        const i = (y * img.width + x) * 4;
        let a = 0,
          n = 0;
        for (let c = 0; c < 3; c++) {
          const d = f[c] - b[c];
          if (Math.abs(d) < 24) continue;
          a += (img.data[i + c] - b[c]) / d;
          n++;
        }
        if (!n) continue;
        a = Math.max(0, Math.min(1, a / n));
        sum += a;
        ys += a * (y - k * probe.row_height);
      }
    return { sum, cy: ys / sum };
  });
}
const ref = Object.fromEntries(Object.entries(shots).map(([k, f]) => [k, ink(read(f))]));
const base = ref.shell ?? Object.values(ref)[0];
const cols = [...Object.keys(ref).filter((k) => ref[k] !== base), ...Object.keys(natives)];
const res = Object.fromEntries([...Object.entries(ref), ...Object.entries(natives).map(([k, f]) => [k, ink(read(f))])]);
console.log(`ink / ${ref.shell ? 'shell' : Object.keys(ref)[0]} ink (dy = centroid offset, px), ${probe.size}px`);
console.log(['fg/bg'.padEnd(16), ...cols.map((c) => c.padStart(20))].join(''));
const summary = {};
rows.forEach(([fg, bg], k) => {
  const cells = cols.map((c) => {
    const r = res[c][k].sum / base[k].sum,
      dy = res[c][k].cy - base[k].cy;
    (summary[c] ??= []).push(r);
    return `${r.toFixed(3)} ${dy >= 0 ? '+' : ''}${dy.toFixed(2)}`.padStart(20);
  });
  console.log([`${fg}/${bg}`.padEnd(16), ...cells].join(''));
});
// Per-pixel difference to the reference over the glyph rows (0..255, RMS of the max channel).
const baseImg = read(shots.shell ?? Object.values(shots)[0]);
const rms = (img) => {
  let s = 0,
    n = 0;
  for (let i = 0; i < img.data.length; i += 4) {
    const d = Math.max(...[0, 1, 2].map((c) => Math.abs(img.data[i + c] - baseImg.data[i + c])));
    s += d * d;
    n++;
  }
  return Math.sqrt(s / n);
};
const files = { ...shots, ...natives };
for (const c of cols) {
  const r = summary[c];
  console.log(
    `${c}: min ${Math.min(...r).toFixed(3)} max ${Math.max(...r).toFixed(3)} worst |log| ${Math.max(...r.map((v) => Math.abs(Math.log(v)))).toFixed(3)} rms ${rms(read(files[c])).toFixed(2)}`,
  );
}
writeFileSync(join(out, 'result.json'), JSON.stringify({ probe, res, cols }, null, 1));
