// Shrink-wrapped chat bubbles. Ported from Pretext's pages/demos/bubbles.model.ts
// (github.com/chenglou/pretext, MIT): CSS `fit-content` under a max-width gives a wrapped bubble
// the whole max-width; Pretext finds the narrowest width that keeps the same line count (binary
// search over widths, each step pure arithmetic).
import { layout, prepare, walkLineRanges } from './vendor/pretext/layout.js';

export const BUBBLE_FONT = '15px "Helvetica Neue", Helvetica, Arial, sans-serif';
export const LINE_HEIGHT = 20;
export const PAD_X = 12;
export const PAD_Y = 8;

export const MESSAGES = [
  { side: 'recv', text: 'Yo did you see the new Pretext library?' },
  { side: 'sent', text: 'yeah! It measures text without the DOM. Pure JavaScript arithmetic' },
  {
    side: 'recv',
    text: "That shrinkwrap demo is wild it finds the exact minimum width for multiline text. CSS can't do that.",
  },
  { side: 'sent', text: '성능 최적화가 정말 많이 되었더라고요 🎉' },
  { side: 'recv', text: 'Oh wow it handles CJK and emoji too??' },
  {
    side: 'sent',
    text: 'And here it runs on BakeNative: widths come from the same text engine that draws this bubble',
  },
  { side: 'recv', text: '웹뷰도 DOM도 없이 네이티브로 그리는데 줄바꿈이 똑같이 맞아요' },
  {
    side: 'sent',
    text: "the best part: zero layout reflow. You could shrinkwrap 10,000 bubbles and the app wouldn't even blink",
  },
];

export function prepareBubbles(messages) {
  const t0 = performance.now();
  const prepared = messages.map((m) => prepare(m.text, BUBBLE_FONT));
  return { prepared, ms: performance.now() - t0 };
}

function wrap(prepared, maxWidth) {
  let widest = 0;
  const lines = walkLineRanges(prepared, maxWidth, (line) => {
    if (line.width > widest) widest = line.width;
  });
  return { lines, widest };
}

/** The narrowest content width with the line count `maxWidth` gives, and that line count. */
export function tightWidth(prepared, maxWidth) {
  const target = layout(prepared, maxWidth, LINE_HEIGHT).lineCount;
  let lo = 1;
  let hi = Math.max(1, Math.ceil(maxWidth));
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (layout(prepared, mid, LINE_HEIGHT).lineCount <= target) hi = mid;
    else lo = mid + 1;
  }
  return { width: Math.ceil(wrap(prepared, lo).widest), lines: target };
}

/** Both renderings at a bubble max-width, and the pixels CSS wastes. */
export function bubbleWidths(prepared, bubbleMaxWidth) {
  const contentMax = bubbleMaxWidth - PAD_X * 2;
  let wasted = 0;
  const widths = prepared.map((p) => {
    const css = wrap(p, contentMax);
    const cssWidth = css.lines > 1 ? bubbleMaxWidth : Math.ceil(css.widest) + PAD_X * 2;
    const tight = tightWidth(p, contentMax);
    const width = tight.width + PAD_X * 2;
    wasted += Math.max(0, cssWidth - width) * (css.lines * LINE_HEIGHT + PAD_Y * 2);
    return { cssWidth, tightWidth: width, lines: tight.lines };
  });
  return { widths, wasted };
}
