// The editorial engine: a multi-column article that reflows around moving orbs every frame.
// Ported from Pretext's demo pages/demos/editorial-engine.ts (github.com/chenglou/pretext, MIT,
// demo by @somnai_dreams): the same obstacle bands, slot carving, cursor hand-off between columns,
// headline fit and pull quotes. What changed: no DOM. `frame()` returns plain line records the
// Octane component draws, and the stage size comes from onLayout.
import {
  layout,
  layoutNextLine,
  layoutWithLines,
  measureNaturalWidth,
  prepare,
  prepareWithSegments,
  walkLineRanges,
} from './vendor/pretext/layout.js';
import { BODY_TEXT, PULLQUOTE_TEXTS } from './editorial-text.js';

export const SERIF = '"Iowan Old Style", "Palatino Linotype", "Book Antiqua", Palatino, serif';
// Small and dense, so an orb dragged through the column pushes many lines aside at once.
export const BODY_FONT = '15px ' + SERIF;
export const BODY_LINE_HEIGHT = 22;
export const PQ_FONT = 'italic 19px ' + SERIF;
export const PQ_LINE_HEIGHT = 27;
export const HEADLINE_TEXT = 'THE FUTURE OF TEXT LAYOUT IS NOT CSS';
const HEADLINE_LETTER_SPACING = -0.5;
const DROP_CAP_LINES = 3;
export const DROP_CAP_SIZE = BODY_LINE_HEIGHT * DROP_CAP_LINES - 4;
export const DROP_CAP_FONT = '700 ' + DROP_CAP_SIZE + 'px ' + SERIF;
const MIN_SLOT_WIDTH = 50;
const NARROW_BREAKPOINT = 760;

export const ORB_DEFS = [
  { fx: 0.52, fy: 0.22, r: 110, vx: 24, vy: 16, color: '196, 163, 90' },
  { fx: 0.18, fy: 0.48, r: 85, vx: -19, vy: 26, color: '100, 140, 255' },
  { fx: 0.74, fy: 0.58, r: 95, vx: 16, vy: -21, color: '232, 100, 130' },
  { fx: 0.38, fy: 0.72, r: 75, vx: -26, vy: -14, color: '80, 200, 140' },
  { fx: 0.86, fy: 0.18, r: 65, vx: -13, vy: 19, color: '150, 100, 220' },
];

/** Measures and analyses every text once (the only step that asks the text system). */
export function prepareArticle() {
  const t0 = performance.now();
  const body = prepareWithSegments(BODY_TEXT, BODY_FONT);
  const pullquotes = PULLQUOTE_TEXTS.map((text) => prepareWithSegments(text, PQ_FONT));
  const dropCapWidth = Math.ceil(measureNaturalWidth(prepare(BODY_TEXT[0], DROP_CAP_FONT))) + 10;
  return {
    body,
    pullquotes: [
      { prepared: pullquotes[0], colIdx: 0, yFrac: 0.48, wFrac: 0.52, side: 'right' },
      { prepared: pullquotes[1], colIdx: 1, yFrac: 0.32, wFrac: 0.5, side: 'left' },
    ],
    dropCap: BODY_TEXT[0],
    dropCapWidth,
    headlines: new Map(),
    prepareMs: performance.now() - t0,
  };
}

export function createOrbs(width, height) {
  return ORB_DEFS.map((d) => ({
    x: d.fx * width,
    y: d.fy * height,
    r: d.r,
    vx: d.vx,
    vy: d.vy,
    paused: false,
    color: d.color,
  }));
}

function breaksInsideWord(prepared, maxWidth) {
  let found = false;
  walkLineRanges(prepared, maxWidth, (line) => {
    if (line.end.graphemeIndex !== 0) found = true;
  });
  return found;
}

/** The largest headline size (binary search) whose lines fit without breaking a word. */
function fitHeadline(article, maxWidth, maxHeight, maxSize) {
  const key = maxWidth + '|' + maxHeight + '|' + maxSize;
  const cached = article.headlines.get(key);
  if (cached) return cached;
  let lo = 20;
  let hi = maxSize;
  let best = { size: lo, lines: [] };
  while (lo <= hi) {
    const size = Math.floor((lo + hi) / 2);
    const font = '700 ' + size + 'px ' + SERIF;
    const lineHeight = Math.round(size * 0.93);
    const prepared = prepareWithSegments(HEADLINE_TEXT, font, { letterSpacing: HEADLINE_LETTER_SPACING });
    if (!breaksInsideWord(prepared, maxWidth) && layout(prepared, maxWidth, lineHeight).height <= maxHeight) {
      best = {
        size,
        lines: layoutWithLines(prepared, maxWidth, lineHeight).lines.map((l, i) => ({
          y: i * lineHeight,
          text: l.text,
        })),
      };
      lo = size + 1;
    } else {
      hi = size - 1;
    }
  }
  article.headlines.set(key, best);
  return best;
}

function circleInterval(cx, cy, r, bandTop, bandBottom, hPad, vPad) {
  const top = bandTop - vPad;
  const bottom = bandBottom + vPad;
  if (top >= cy + r || bottom <= cy - r) return null;
  const minDy = cy >= top && cy <= bottom ? 0 : cy < top ? top - cy : cy - bottom;
  if (minDy >= r) return null;
  const maxDx = Math.sqrt(r * r - minDy * minDy);
  return { left: cx - maxDx - hPad, right: cx + maxDx + hPad };
}

/** The free intervals of a line band once the blocked ones are cut out (wrap-geometry.ts). */
function carveSlots(base, blocked) {
  let slots = [base];
  for (const b of blocked) {
    const next = [];
    for (const s of slots) {
      if (b.right <= s.left || b.left >= s.right) {
        next.push(s);
        continue;
      }
      if (b.left > s.left) next.push({ left: s.left, right: b.left });
      if (b.right < s.right) next.push({ left: b.right, right: s.right });
    }
    slots = next;
  }
  return slots.filter((s) => s.right - s.left >= MIN_SLOT_WIDTH);
}

function layoutColumn(prepared, cursor, x, y, w, h, circles, rects, singleSlot, out) {
  let lineTop = y;
  while (lineTop + BODY_LINE_HEIGHT <= y + h) {
    const bandBottom = lineTop + BODY_LINE_HEIGHT;
    const blocked = [];
    for (const c of circles) {
      const iv = circleInterval(c.cx, c.cy, c.r, lineTop, bandBottom, c.hPad, c.vPad);
      if (iv) blocked.push(iv);
    }
    for (const r of rects) {
      if (bandBottom <= r.y || lineTop >= r.y + r.h) continue;
      blocked.push({ left: r.x, right: r.x + r.w });
    }
    let slots = carveSlots({ left: x, right: x + w }, blocked);
    if (singleSlot && slots.length > 1) {
      slots = [slots.reduce((best, s) => (s.right - s.left > best.right - best.left ? s : best))];
    }
    for (const slot of slots) {
      const line = layoutNextLine(prepared, slot.right - slot.left, cursor);
      if (line === null) return null;
      out.push({ k: out.length, x: Math.round(slot.left), y: Math.round(lineTop), text: line.text });
      cursor = line.end;
    }
    lineTop += BODY_LINE_HEIGHT;
  }
  return cursor;
}

/** Moves the orbs by `dt` seconds, bouncing off the stage edges and pushing each other apart. */
export function stepOrbs(orbs, dt, width, height, narrow, dragged) {
  const scale = narrow ? 0.58 : 1;
  const active = narrow ? 3 : orbs.length;
  const gutter = narrow ? 20 : 48;
  const bottomGap = narrow ? 16 : 20;
  let moving = false;
  for (let i = 0; i < active; i++) {
    const o = orbs[i];
    const r = o.r * scale;
    if (o.paused || i === dragged) continue;
    moving = true;
    o.x += o.vx * dt;
    o.y += o.vy * dt;
    if (o.x - r < 0) {
      o.x = r;
      o.vx = Math.abs(o.vx);
    }
    if (o.x + r > width) {
      o.x = width - r;
      o.vx = -Math.abs(o.vx);
    }
    if (o.y - r < gutter * 0.5) {
      o.y = r + gutter * 0.5;
      o.vy = Math.abs(o.vy);
    }
    if (o.y + r > height - bottomGap) {
      o.y = height - bottomGap - r;
      o.vy = -Math.abs(o.vy);
    }
  }
  for (let i = 0; i < active; i++) {
    const a = orbs[i];
    for (let j = i + 1; j < active; j++) {
      const b = orbs[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const min = (a.r + b.r) * scale + (narrow ? 12 : 20);
      if (dist >= min || dist <= 0.1) continue;
      const f = (min - dist) * 0.8;
      if (!a.paused && i !== dragged) {
        a.vx -= (dx / dist) * f * dt;
        a.vy -= (dy / dist) * f * dt;
      }
      if (!b.paused && j !== dragged) {
        b.vx += (dx / dist) * f * dt;
        b.vy += (dy / dist) * f * dt;
      }
    }
  }
  return moving;
}

export function hitOrb(orbs, x, y, narrow) {
  const scale = narrow ? 0.58 : 1;
  const active = narrow ? 3 : orbs.length;
  for (let i = active - 1; i >= 0; i--) {
    const o = orbs[i];
    const r = o.r * scale;
    if ((x - o.x) ** 2 + (y - o.y) ** 2 <= r * r) return i;
  }
  return -1;
}

/** One frame of the article at a stage size: every positioned line, the orbs, the pull quotes. */
export function frame(article, orbs, width, height) {
  const narrow = width < NARROW_BREAKPOINT;
  const gutter = narrow ? 20 : 48;
  const colGap = narrow ? 20 : 40;
  const bottomGap = narrow ? 16 : 20;
  const scale = narrow ? 0.58 : 1;
  const active = narrow ? 3 : orbs.length;
  const circles = [];
  for (let i = 0; i < active; i++) {
    const o = orbs[i];
    circles.push({ cx: o.x, cy: o.y, r: o.r * scale, hPad: narrow ? 10 : 14, vPad: narrow ? 2 : 4 });
  }

  const headlineWidth = Math.min(width - gutter * 2 - (narrow ? 12 : 0), 1000);
  const headline = fitHeadline(article, headlineWidth, Math.floor(height * (narrow ? 0.2 : 0.24)), narrow ? 38 : 92);
  const headlineLineHeight = Math.round(headline.size * 0.93);
  const bodyTop = gutter + headline.lines.length * headlineLineHeight + (narrow ? 14 : 20);
  const bodyHeight = height - bodyTop - bottomGap;
  const columns = width > 1000 ? 3 : width > 640 ? 2 : 1;
  const columnWidth = Math.floor((Math.min(width, 1500) - gutter * 2 - colGap * (columns - 1)) / columns);
  const contentLeft = Math.round((width - (columns * columnWidth + (columns - 1) * colGap)) / 2);

  const dropCap = { x: contentLeft, y: bodyTop, w: article.dropCapWidth, h: DROP_CAP_LINES * BODY_LINE_HEIGHT + 2 };
  const quotes = [];
  if (!narrow) {
    for (const q of article.pullquotes) {
      if (q.colIdx >= columns) continue;
      const w = Math.round(columnWidth * q.wFrac);
      const lines = layoutWithLines(q.prepared, w - 20, PQ_LINE_HEIGHT).lines;
      const colX = contentLeft + q.colIdx * (columnWidth + colGap);
      const x = q.side === 'right' ? colX + columnWidth - w : colX;
      const y = Math.round(bodyTop + bodyHeight * q.yFrac);
      quotes.push({
        x,
        y,
        w,
        h: lines.length * PQ_LINE_HEIGHT + 16,
        colIdx: q.colIdx,
        lines: lines.map((l, i) => ({ x: x + 20, y: y + 8 + i * PQ_LINE_HEIGHT, text: l.text })),
      });
    }
  }

  const body = [];
  let cursor = { segmentIndex: 0, graphemeIndex: 1 };
  for (let c = 0; c < columns && cursor; c++) {
    const x = contentLeft + c * (columnWidth + colGap);
    const rects = [];
    if (c === 0) rects.push({ x: dropCap.x - 2, y: dropCap.y - 2, w: dropCap.w, h: dropCap.h });
    for (const q of quotes) if (q.colIdx === c) rects.push(q);
    cursor = layoutColumn(article.body, cursor, x, bodyTop, columnWidth, bodyHeight, circles, rects, narrow, body);
  }

  return {
    narrow,
    headline: { x: gutter, y: gutter, size: headline.size, lineHeight: headlineLineHeight, lines: headline.lines },
    dropCap,
    quotes,
    quoteLines: quotes.flatMap((q) => q.lines).map((l, k) => ({ k, x: l.x, y: l.y, text: l.text })),
    body,
    orbs: orbs.slice(0, active).map((o) => ({ x: o.x, y: o.y, r: o.r * scale, color: o.color, paused: o.paused })),
  };
}
