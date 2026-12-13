// css-c1-paint: per-effect pixel results. parity5 attributes a differing pixel to the
// deepest element whose border box contains it, so a shadow or outline outside its tile counts
// for the grid. This reads each cell's PNGs and counts, per tile, the differing pixels in the
// tile's ink region: its border box grown by 13 CSS px (half the 26 px gap, so regions do not
// overlap). Same per-pixel threshold as parity5 (any channel > 12/255).
//   node tests/e2e/parity5/effects-table.ts [--platform windows|mac|ios] [cell-dir ...]
//   (default: windows, every css-c1-paint cell of that platform)
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const { PNG } = createRequire(join(here, '../../parity/package.json'))('pngjs');
const argv = process.argv.slice(2);
const pi = argv.indexOf('--platform');
const platform = pi >= 0 ? argv.splice(pi, 2)[1] : 'windows';
// iOS cells live in ios-<device> and name the native capture hydrated.png.
const base = join(here, '../.e2e/parity5');
const root =
  platform === 'ios' ? join(base, readdirSync(base).find((d) => d.startsWith('ios-')) ?? 'ios') : join(base, platform);
const cells = argv.length
  ? argv
  : readdirSync(root)
      .filter((d) => d.startsWith('css-c1-paint-'))
      .map((d) => join(root, d));
const GROW = 13,
  THRESHOLD = 12;

const rows = new Map();
for (const dir of cells) {
  const cell = dir.split(/[\\/]/).pop();
  const web = PNG.sync.read(readFileSync(join(dir, 'chromium.png')));
  const nat = PNG.sync.read(readFileSync(join(dir, platform === 'ios' ? 'hydrated.png' : `${platform}-hydrated.png`)));
  const dump = JSON.parse(readFileSync(join(dir, 'chromium.json'), 'utf8'));
  const s = dump.scale;
  for (const n of dump.nodes.filter((n) => / div\.p-tile\.[^ ]+$/.test(n.sel))) {
    const name = n.sel.match(/div\.p-tile\.(?:p-fill\.)?([a-z-]+)/)[1];
    const [x, y, w, h] = n.rect;
    const x0 = Math.max(0, Math.floor((x - GROW) * s)),
      y0 = Math.max(0, Math.floor((y - GROW) * s));
    const x1 = Math.min(web.width, nat.width, Math.ceil((x + w + GROW) * s)),
      y1 = Math.min(web.height, nat.height, Math.ceil((y + h + GROW) * s));
    let diff = 0,
      total = 0,
      maxd = 0;
    for (let py = y0; py < y1; py++)
      for (let px = x0; px < x1; px++) {
        const i = (py * web.width + px) * 4,
          k = (py * nat.width + px) * 4;
        const d = Math.max(...[0, 1, 2].map((c) => Math.abs(web.data[i + c] - nat.data[k + c])));
        total++;
        maxd = Math.max(maxd, d);
        if (d > THRESHOLD) diff++;
      }
    if (!rows.has(name)) rows.set(name, []);
    rows.get(name).push({ cell, pct: (100 * diff) / total, maxd });
  }
}
console.log(`| effect (tile) | ${[...rows.values()][0].map((r) => r.cell.replace('css-c1-paint-', '')).join(' | ')} |`);
console.log(`| --- | ${[...rows.values()][0].map(() => '---').join(' | ')} |`);
for (const [name, rs] of rows)
  console.log(`| ${name} | ${rs.map((r) => `${r.pct.toFixed(2)}% (max ${r.maxd})`).join(' | ')} |`);
