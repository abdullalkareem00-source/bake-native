// Where Chromium draws an underline (text-decoration: underline, every other property auto),
// with the parity test face, at 1x, 2x and 3x: the device rows it fills, against the baseline.
// docs/design/text-underline.md holds the table and the rule it confirms.
//   node tests/e2e/parity5/underline-probe.ts   (from tests/e2e)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const require = createRequire(join(process.cwd(), 'package.json'));
const { PNG } = require('pngjs');
const { chromium } = require('playwright');
const font = readFileSync(join(process.cwd(), 'parity5/fonts/BakeParitySans-Regular.ttf')).toString('base64');
const sizes = [10, 12, 13, 14, 15, 16, 18, 20, 24, 28, 32, 40, 48];
const browser = await chromium.launch({ args: ['--force-color-profile=srgb', '--disable-lcd-text'] });
for (const scale of [1, 2, 3]) {
  const page = await browser.newPage({ viewport: { width: 400, height: 1400 }, deviceScaleFactor: scale });
  const rows = sizes
    .map(
      (s, i) =>
        `<div style="position:absolute;left:10px;top:${10 + i * 100.37}px;font-size:${s}px;line-height:normal"><span style="text-decoration:underline;text-decoration-color:#000;color:transparent">HHHHHHHHHH</span><span class="b" style="display:inline-block;width:1px;height:0"></span></div>`,
    )
    .join('');
  await page.setContent(
    `<style>@font-face{font-family:P;src:url(data:font/ttf;base64,${font})} *{font-family:P;font-synthesis:none;margin:0} body{background:#fff}</style>${rows}`,
  );
  await page.evaluate(() => document.fonts.ready);
  const base = await page.evaluate(() =>
    [...document.querySelectorAll('.b')].map((b) => b.getBoundingClientRect().bottom),
  );
  const png = PNG.sync.read(await page.screenshot());
  const out = [];
  sizes.forEach((sz, i) => {
    const x = Math.round(30 * scale);
    let top = -1,
      bottom = -1,
      partial = [];
    for (let y = Math.round((10 + i * 100.37) * scale); y < Math.round((10 + i * 100.37 + 90) * scale); y++) {
      const v = 255 - png.data[(y * png.width + x) * 4];
      if (v > 0) {
        if (top < 0) top = y;
        bottom = y;
        partial.push(v);
      }
    }
    const bl = base[i] * scale;
    out.push(
      `${sz}px: baseline ${bl.toFixed(2)} dev, underline rows ${top}..${bottom} (offset ${(top - bl).toFixed(2)}, thick ${bottom - top + 1}) [${partial.join(',')}]`,
    );
  });
  console.log(`scale ${scale}\n  ` + out.join('\n  '));
  await page.close();
}
await browser.close();
