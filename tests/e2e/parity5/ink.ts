#!/usr/bin/env node
// Where do the pixel differences of a structure-identical cell come from? For every text element
// (same box on both sides), the ink inside its box in the native and the Chromium PNG: bounding
// box (device px) and total ink (sum of the colour distance from the box's background).
//   ink within 1 device px and similar total ink  → rasterisation (glyph AA / hinting / gamma)
//   ink box offset > 1 device px                   → a real placement difference (reported)
//   same box, much more / less ink                  → weight / smoothing difference (reported)
//   node tests/e2e/parity5/ink.ts <cell dir> [<cell dir> ...]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';

export function inkReport(dir) {
  const rep = JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8'));
  const platform = rep.platform;
  const native = JSON.parse(readFileSync(join(dir, `${platform}.json`), 'utf8')).tree;
  const web = JSON.parse(readFileSync(join(dir, 'chromium.json'), 'utf8'));
  const a = PNG.sync.read(readFileSync(join(dir, `${platform}-hydrated.png`)));
  const b = PNG.sync.read(readFileSync(join(dir, 'chromium.png')));
  const s = rep.scale;
  const natBy = new Map(native.nodes.map((n) => [n.path, n]));
  const out = [];
  for (const w of web.nodes) {
    const n = natBy.get(w.path);
    if (!n || !w.text || !(w.rect[2] > 0) || n.role !== 'text') continue;
    if (Math.max(...[0, 1, 2, 3].map((i) => Math.abs(n.rect[i] - w.rect[i]))) > 0.5) continue; // geometry differs: not this check
    const x0 = Math.floor(w.rect[0] * s),
      y0 = Math.floor(w.rect[1] * s);
    const x1 = Math.min(a.width, b.width, Math.ceil((w.rect[0] + w.rect[2]) * s)),
      y1 = Math.min(a.height, b.height, Math.ceil((w.rect[1] + w.rect[3]) * s));
    if (x1 <= x0 || y1 <= y0) continue;
    const measure = (img) => {
      const bg = [0, 1, 2].map((c) => img.data[(y0 * img.width + x0) * 4 + c]);
      let bx0 = Infinity,
        by0 = Infinity,
        bx1 = -1,
        by1 = -1,
        ink = 0;
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          const i = (y * img.width + x) * 4;
          const d = Math.max(...[0, 1, 2].map((c) => Math.abs(img.data[i + c] - bg[c])));
          ink += d;
          if (d > 48) {
            bx0 = Math.min(bx0, x);
            by0 = Math.min(by0, y);
            bx1 = Math.max(bx1, x);
            by1 = Math.max(by1, y);
          }
        }
      return { box: bx1 >= 0 ? [bx0, by0, bx1, by1] : null, ink };
    };
    const ma = measure(a),
      mb = measure(b);
    if (!ma.box || !mb.box) continue;
    const off = ma.box.map((v, i) => v - mb.box[i]);
    out.push({
      sel: w.sel,
      text: w.text.slice(0, 30),
      offset: off,
      maxOffset: Math.max(...off.map(Math.abs)),
      inkRatio: ma.ink / mb.ink,
    });
  }
  const within1 = out.filter((o) => o.maxOffset <= 1).length;
  const inkRatios = out.map((o) => o.inkRatio).sort((x, y) => x - y);
  const median = inkRatios[Math.floor(inkRatios.length / 2)] ?? 1;
  return {
    cell: rep.cell,
    platform,
    scale: s,
    textNodes: out.length,
    inkBoxWithin1px: within1,
    medianInkRatio: median,
    offsets: out.filter((o) => o.maxOffset > 1).sort((x, y) => y.maxOffset - x.maxOffset),
  };
}

if (process.argv[1]?.endsWith('ink.ts')) {
  for (const dir of process.argv.slice(2)) {
    const r = inkReport(dir);
    writeFileSync(join(dir, 'ink.json'), JSON.stringify(r, null, 2));
    console.log(
      `${r.platform} ${r.cell} @${r.scale}x: ${r.textNodes} text nodes, ink box within 1 device px: ${r.inkBoxWithin1px}, ` +
        `median ink native/Chromium ${r.medianInkRatio.toFixed(3)}`,
    );
    for (const o of r.offsets.slice(0, 6))
      console.log(
        `   offset ${JSON.stringify(o.offset)} (x0,y0,x1,y1 device px) ink ×${o.inkRatio.toFixed(2)} ${o.sel.replace(/^#root > /, '').slice(-90)} "${o.text}"`,
      );
  }
}
