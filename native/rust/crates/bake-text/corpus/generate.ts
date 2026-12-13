import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../../../../../tests/parity/package.json', import.meta.url));
const { chromium } = require('playwright');
const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const cases = JSON.parse(await read('./cases.json'));
const font = await readFile(new URL('./fonts/BakeCorpusSans-Regular.ttf', import.meta.url));
const widths = [null, 0.5, 1, 20, 37, 50, 64, 80, 100, 128, 150, 200, 256, 308, 400, 1000];

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><html lang="en"><meta charset="utf-8">
    <style>
      @font-face { font-family: "Bake Corpus Sans"; src: url(data:font/ttf;base64,${font.toString('base64')}); }
      body { margin: 0; }
      #sample { font-family: "Bake Corpus Sans"; font-synthesis: none; text-spacing-trim: space-all; text-autospace: no-autospace; tab-size: 8; }
      #sample > span { vertical-align: top; }
    </style>
    <div id="sample"></div>`);
  const fixtures = await page.evaluate(async ({ cases, widths }) => {
    const block = document.querySelector('#sample') as HTMLElement;
    const [face] = await document.fonts.load('16px "Bake Corpus Sans"');
    if (!face || face.status !== 'loaded') throw new Error('Corpus font did not load');
    const range = document.createRange();
    const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
    const styleRun = (element, style) => {
      element.style.fontSize = `${style.fontSize}px`;
      element.style.letterSpacing = `${style.letterSpacing ?? 0}px`;
      element.style.textDecoration = style.underline ? 'underline' : 'none';
    };
    return cases.map(({ id, style, text, runs }) => {
      const mode = style.whiteSpace ?? 'normal';
      // bake-text consumes the same whitespace-normalized input as its host.
      if (text !== undefined && ['normal', 'nowrap', 'pre-line'].includes(mode)) {
        text = mode === 'pre-line'
          ? text.split('\n').map(line => line.replace(/[\t ]+/g, ' ').replace(/^ | $/g, '')).join('\n')
          : text.replace(/[\t\r\n ]+/g, ' ').replace(/^ | $/g, '');
      }
      styleRun(block, style);
      block.style.whiteSpace = mode;
      // Line breaking.
      block.style.wordBreak = style.wordBreak ?? 'normal';
      block.style.overflowWrap = style.overflowWrap ?? 'normal';
      block.style.lineHeight = `${style.lineHeight}px`;
      block.style.width = 'max-content';
      block.replaceChildren();
      const input = runs ?? [{ text }];
      // Calibrate the text rect's top offset at each inline run's font size.
      const tops = input.map(run => {
        const container = runs ? block.appendChild(document.createElement('span')) : block;
        styleRun(container, { ...style, ...run });
        const probe = container.appendChild(document.createTextNode('M'));
        range.selectNodeContents(probe);
        const top = range.getBoundingClientRect().top - block.getBoundingClientRect().top;
        block.replaceChildren();
        return top;
      });
      let offset = 0;
      const segments = input.flatMap((run, i) => {
        const container = runs ? block.appendChild(document.createElement('span')) : block;
        styleRun(container, { ...style, ...run });
        const node = container.appendChild(document.createTextNode(run.text));
        const top = tops[i];
        const result = [...segmenter.segment(run.text)].map(({ index, segment }) => ({
          node, index, segment, start: offset + index, top,
        }));
        offset += run.text.length;
        return result;
      });
      const expected = widths.map(width => {
        block.style.textAlign = 'left';
        block.style.width = width === null ? 'max-content' : `${width}px`;
        const blockRect = block.getBoundingClientRect();
        const rows = Array.from({ length: Math.round(blockRect.height / style.lineHeight) }, () => []);
        for (const { node, index, segment, start, top } of segments) {
          range.setStart(node, index);
          range.setEnd(node, index + segment.length);
          for (const rect of range.getClientRects()) {
            const row = Math.round((rect.top - blockRect.top - top) / style.lineHeight);
            if (rows[row] && (rect.width || segment === '\n')) {
              rows[row].push({ node, index, start, segment, left: rect.left, right: rect.right });
            }
          }
        }
        const lineStarts = rows.map((row, i) => {
          if (i === 0) return 0;
          if (!row.length) throw new Error(`${id} width=${width}: no DOM ranges for line ${i}`);
          return row[0].start;
        });
        const rangeWidth = (row) => row.length
          ? Math.max(...row.map(r => r.right)) - Math.min(...row.map(r => r.left)) : 0;
        // Use Chromium's alignment shift to measure the effective width after hanging.
        block.style.textAlign = 'right';
        const measured = rows.map(row => {
          const full = rangeWidth(row);
          if (mode === 'pre' || mode === 'break-spaces' || width === null || !row.length) return full;
          const { node, index, segment, left } = row[0];
          range.setStart(node, index);
          range.setEnd(node, index + segment.length);
          const shift = range.getBoundingClientRect().left - left;
          if (shift > 0) return blockRect.width - shift;
          // Blink does not shift overflowing lines for right alignment. In this case
          // use the rendered content (or the box width if only preserved spaces overflow).
          while (row.length && /^[ \t\n\u3000]+$/.test(row.at(-1).segment)) {
            row.pop();
          }
          const content = rangeWidth(row);
          return mode === 'pre-wrap' ? Math.max(content, Math.min(full, width)) : content;
        });
        return { width, lineStarts, lineCount: rows.length, size: [width === null ? blockRect.width : Math.max(0, ...measured), blockRect.height] };
      });
      return { id, ...(runs ? { runs } : { text }), style, expected };
    });
  }, { cases, widths });

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument');
  for (const { id, text, runs, style } of fixtures) {
    await page.locator('#sample').evaluate((el, { text, runs, style }) => {
      el.style.whiteSpace = style.whiteSpace ?? 'normal';
      el.style.wordBreak = style.wordBreak ?? 'normal';
      el.style.overflowWrap = style.overflowWrap ?? 'normal';
      el.textContent = text ?? runs.map(r => r.text).join('');
    }, { text, runs, style });
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#sample' });
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    if (fonts.some(f => !f.isCustomFont || f.postScriptName !== 'BakeCorpusSans-Regular')) {
      throw new Error(`${id} used a fallback font: ${JSON.stringify(fonts)}`);
    }
  }

  const { version } = require('playwright/package.json');
  const header = { chromium: browser.version(), playwright: version, font: 'Bake Corpus Sans' };
  const output = JSON.stringify({ ...header, cases: fixtures }, null, 2)
    .replace(/\{\n\s+"width":[\s\S]*?\n\s+\}/g, entry => JSON.stringify(JSON.parse(entry)));
  await writeFile(new URL('./chromium.json', import.meta.url), output + '\n');
} finally {
  await browser.close();
}
