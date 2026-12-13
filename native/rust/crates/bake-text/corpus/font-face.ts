// The @font-face corpus in Chromium (Playwright): font matching (two static weights and
// a variable face), unicode-range segments and the first available font. For each case and
// container width: line starts, each line's width, the first baseline and the block height with
// `line-height: normal`, all in CSS px as Chromium reports them (LayoutUnit, 1/64 px).
//   node native/rust/crates/bake-text/corpus/font-face.ts   -> font-face.json
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../../../../../tests/parity/package.json', import.meta.url));
const { chromium } = require('playwright');
const dir = new URL('./fonts/face/', import.meta.url);
const css = await readFile(new URL('faces.css', dir), 'utf8');
// The same rules with each url() as a data: URL (no server).
const inline = await (async () => {
  let out = css;
  for (const m of css.matchAll(/url\(([^)]+)\)/g)) {
    const bytes = await readFile(new URL(m[1], dir));
    const type = m[1].endsWith('.woff2') ? 'font/woff2' : 'font/ttf';
    out = out.replace(m[0], `url(data:${type};base64,${bytes.toString('base64')})`);
  }
  return out;
})();

const TEXT = 'Sphinx of black quartz, judge my vow 0123456789 times';
const cases = [];
for (const weight of [100, 300, 400, 500, 600, 700, 900]) cases.push({ id: `static-${weight}`, family: '"Bake Face"', weight, size: 16, text: TEXT });
for (const weight of [100, 250, 400, 550, 700, 900]) cases.push({ id: `variable-${weight}`, family: '"Bake Face Var"', weight, size: 16, text: TEXT });
cases.push({ id: 'variable-24px-350', family: '"Bake Face Var"', weight: 350, size: 24, text: 'Waffle lift 1,234.50 off' });
cases.push({ id: 'unicode-range', family: '"Bake Face Mixed"', weight: 400, size: 16, text: TEXT });
cases.push({ id: 'first-available', family: '"Bake Face Digits", "Bake Face"', weight: 400, size: 16, text: TEXT });
cases.push({ id: 'first-available-bold', family: '"Bake Face Digits", "Bake Face"', weight: 700, size: 20, text: TEXT });
const widths = [null, 80, 120, 173, 260];

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><html lang="en"><meta charset="utf-8">
    <style>${inline}
      body { margin: 0; }
      #b { font-synthesis: none; line-height: normal; white-space: normal; }
      #probe { display: inline-block; width: 0; height: 0; }
    </style><div id="b"></div>`);
  const expected = await page.evaluate(async ({ cases, widths }) => {
    await Promise.all([...document.fonts].map((f) => f.load()));
    const b = document.querySelector('#b') as HTMLElement;
    const range = document.createRange();
    return cases.map((c) => {
      b.style.fontFamily = c.family;
      b.style.fontWeight = String(c.weight);
      b.style.fontSize = `${c.size}px`;
      b.innerHTML = '<span id="probe"></span>';
      const text = b.appendChild(document.createTextNode(c.text));
      const probe = b.querySelector('#probe');
      return {
        ...c,
        expected: widths.map((w) => {
          b.style.width = w === null ? 'max-content' : `${w}px`;
          const box = b.getBoundingClientRect();
          const lines = [];
          for (let i = 0; i < c.text.length; i++) {
            range.setStart(text, i);
            range.setEnd(text, i + 1);
            const r = range.getClientRects()[0];
            if (!r) continue;
            let line = lines.find((l) => Math.abs(l.top - r.top) < 1);
            if (!line) lines.push((line = { top: r.top, start: i, left: r.left, right: r.left }));
            if (c.text[i] !== ' ') line.right = Math.max(line.right, r.right);
          }
          return {
            width: w,
            lineStarts: lines.map((l) => l.start),
            lineWidths: lines.map((l) => l.right - l.left),
            baseline: probe.getBoundingClientRect().bottom - box.top,
            height: box.height,
          };
        }),
      };
    });
  }, { cases, widths });
  await writeFile(new URL('./font-face.json', import.meta.url), JSON.stringify({ chromium: browser.version(), css: 'fonts/face/faces.css', cases: expected }, null, 1) + '\n');
  console.log(`${expected.length} cases, Chromium ${browser.version()}`);
} finally {
  await browser.close();
}
