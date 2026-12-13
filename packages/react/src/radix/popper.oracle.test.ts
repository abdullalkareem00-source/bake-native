/*
This oracle owns the placement that `computePlacement` returns for Radix's Popper on native
targets: the side and align it takes, where the content goes, the room left for it, and where its
arrow and transform origin sit. It owns `packages/react/src/radix/popper.js#computePlacement`.

```ts
computePlacement({ anchor, content, view, side: 'bottom', align: 'start', ... })
// → side / align: Floating UI's final placement, as Radix's data-side / data-align
// → x / y: Floating UI's position for strategy 'fixed'
// → availableWidth / availableHeight: Floating UI size()'s room
// → arrowX / arrowY, cannotCenterArrow, transformOrigin: arrow() and Radix's transformOrigin
```

A shadcn Popover or Tooltip on the web is placed by `@radix-ui/react-popper`, which runs
`@floating-ui/react-dom` with `strategy: 'fixed'` and the middleware chain offset → shift
(limitShift when sticky is 'partial') → flip → size → arrow → transformOrigin. On a native target
the same content must land on the same pixels, or the parity screenshot against Chromium differs.
So the question is not whether the native placement looks sensible: when a `bottom-start`
popover would overflow the bottom of the screen and also hang past the right edge, does it end
on the side and with the align Chromium shows, at the same x?

Three parts decide it. The chain order: shift runs before flip, so flip sees the content already
moved along its anchor. Flip's fallbacks: for an aligned placement Floating UI also tries the
opposite align, and it measures overflow on both axes. The arrow: when the anchor's centre is
outside the content's reach, the arrow is clamped and Radix hides it, and the transform origin
falls back to the aligned edge.

The laws, each for every anchor rect, content size, viewport and Radix prop set the grammar
generates (side, align, sideOffset, alignOffset, avoidCollisions, collisionPadding, sticky,
direction, an arrow box and arrowPadding):
the placed side and align equal Floating UI's final placement (the placement law); the content's
x and y equal Floating UI's (the position law); availableWidth and availableHeight equal what
size() passes to its apply (the available-size law); the arrow offsets, whether the arrow is
centred, and the transform origin equal arrow()'s data and Radix's transformOrigin middleware
(the arrow law).

The model is Floating UI itself: `@floating-ui/core`'s published module with its `async` and
`await` keywords removed, so that over a synchronous platform it runs the same algorithm without
promises (the module awaits nothing but platform calls and middleware results). The platform
describes the DOM Radix runs in: the anchor's client rect, the content wrapper at the origin with
the content's size, the viewport as the only clipping rect (Radix passes an empty boundary list),
the wrapper as the arrow's offset parent, and no scale. Radix's transformOrigin middleware is
written out from its source. The driver calls `computePlacement` and records each group of
results; production errors are recorded too. Every number is compared to 1/1000 px.

Limits: the hide middleware (`hideWhenDetached`) and explicit `collisionBoundary` are not covered,
since the native Popper refuses both; coordinates are in quarter pixels; the viewport has no
scroll offset; a page zoom or transform scale is not modelled.
*/
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import fc from 'fast-check';
import { differs, oracleProperty, pass } from '@tanstack/oracles';
import type { Observation } from '@tanstack/oracles';
import { computePlacement } from './popper.js';

type Side = 'top' | 'right' | 'bottom' | 'left';
type Align = 'start' | 'center' | 'end';
interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface History {
  view: { width: number; height: number };
  anchor: Rect;
  content: { width: number; height: number };
  side: Side;
  align: Align;
  sideOffset: number;
  alignOffset: number;
  avoidCollisions: boolean;
  collisionPadding: number | { top?: number; right?: number; bottom?: number; left?: number };
  sticky: 'partial' | 'always';
  rtl: boolean;
  arrow: { width: number; height: number } | null;
  arrowPadding: number;
}
interface Expected {
  placement: { side: string; align: string };
  position: { x: number; y: number };
  available: { width: number; height: number };
  arrow: { x: number | null; y: number | null; centered: boolean; transformOrigin: string };
}

// ---- The model: Floating UI's own module, made synchronous. ----

const coreRequire = createRequire(createRequire(import.meta.url).resolve('@floating-ui/core/package.json'));
const coreFile = join(dirname(coreRequire.resolve('@floating-ui/core/package.json')), 'dist/floating-ui.core.mjs');
const utilsUrl = pathToFileURL(coreRequire.resolve('@floating-ui/utils')).href;
const syncSource = readFileSync(coreFile, 'utf8')
  .replace(/\basync\s+/g, '')
  .replace(/\bawait\s+/g, '')
  .replaceAll("'@floating-ui/utils'", JSON.stringify(utilsUrl));
if (/\bawait\b|\basync\b|Promise/.test(syncSource))
  throw new Error('@floating-ui/core: the synchronous copy still awaits something; the model would not be Floating UI.');
const syncDir = join(dirname(coreFile), '..', '..', '..', '.cache', 'oracles');
mkdirSync(syncDir, { recursive: true });
// Named by its content and written by rename, so parallel workers never import a half-written copy.
const syncFile = join(syncDir, `floating-ui-core-sync-${createHash('sha256').update(syncSource).digest('hex').slice(0, 16)}.mjs`);
if (!existsSync(syncFile)) {
  const partial = `${syncFile}.${process.pid}.${Math.random().toString(36).slice(2)}`;
  writeFileSync(partial, syncSource);
  renameSync(partial, syncFile);
}
const fui: any = await import(/* @vite-ignore */ pathToFileURL(syncFile).href);

/** Radix's transformOrigin middleware (react-popper 1.4, `transformOrigin`). */
const radixTransformOrigin = (options: { arrowWidth: number; arrowHeight: number }) => ({
  name: 'transformOrigin',
  options,
  fn(data: any) {
    const { placement, rects, middlewareData } = data;
    const isArrowHidden = middlewareData.arrow?.centerOffset !== 0;
    const arrowWidth = isArrowHidden ? 0 : options.arrowWidth;
    const arrowHeight = isArrowHidden ? 0 : options.arrowHeight;
    const [placedSide, placedAlign = 'center'] = placement.split('-');
    const noArrowAlign = ({ start: '0%', center: '50%', end: '100%' } as Record<string, string>)[placedAlign];
    const arrowXCenter = (middlewareData.arrow?.x ?? 0) + arrowWidth / 2;
    const arrowYCenter = (middlewareData.arrow?.y ?? 0) + arrowHeight / 2;
    let x = '';
    let y = '';
    if (placedSide === 'bottom') {
      x = isArrowHidden ? noArrowAlign : `${arrowXCenter}px`;
      y = `${-arrowHeight}px`;
    } else if (placedSide === 'top') {
      x = isArrowHidden ? noArrowAlign : `${arrowXCenter}px`;
      y = `${rects.floating.height + arrowHeight}px`;
    } else if (placedSide === 'right') {
      x = `${-arrowHeight}px`;
      y = isArrowHidden ? noArrowAlign : `${arrowYCenter}px`;
    } else {
      x = `${rects.floating.width + arrowHeight}px`;
      y = isArrowHidden ? noArrowAlign : `${arrowYCenter}px`;
    }
    return { data: { x, y } };
  },
});

const round = (n: number) => Math.round(n * 1000) / 1000 + 0;
const roundLengths = (s: string) => s.replace(/-?\d+(\.\d+)?(e-?\d+)?/g, (n) => String(round(Number(n))));

/** What Radix on Chromium does with these boxes and props. */
function model(h: History): Expected {
  const floating = { kind: 'floating', clientWidth: h.content.width, clientHeight: h.content.height };
  const reference = { kind: 'reference' };
  const arrowEl = h.arrow ? { kind: 'arrow' } : null;
  const platform = {
    getElementRects: () => ({
      reference: { ...h.anchor },
      floating: { x: 0, y: 0, width: h.content.width, height: h.content.height },
    }),
    getClippingRect: () => ({ x: 0, y: 0, width: h.view.width, height: h.view.height }),
    getDimensions: (el: any) => (el.kind === 'arrow' ? { ...h.arrow! } : { ...h.content }),
    getOffsetParent: (el: any) => (el.kind === 'arrow' ? floating : undefined),
    isElement: (el: any) => el != null && typeof el === 'object' && 'kind' in el,
    isRTL: () => h.rtl,
    getScale: () => ({ x: 1, y: 1 }),
  };
  const collisionPadding =
    typeof h.collisionPadding === 'number'
      ? h.collisionPadding
      : { top: 0, right: 0, bottom: 0, left: 0, ...h.collisionPadding };
  const detectOverflowOptions = { padding: collisionPadding, boundary: [], altBoundary: false };
  const arrowWidth = h.arrow?.width ?? 0;
  const arrowHeight = h.arrow?.height ?? 0;
  let available = { width: NaN, height: NaN };
  const result = fui.computePosition(reference, floating, {
    strategy: 'fixed',
    placement: h.side + (h.align !== 'center' ? '-' + h.align : ''),
    platform,
    middleware: [
      fui.offset({ mainAxis: h.sideOffset + arrowHeight, alignmentAxis: h.alignOffset }),
      h.avoidCollisions &&
        fui.shift({
          mainAxis: true,
          crossAxis: false,
          ...(h.sticky === 'partial' ? { limiter: fui.limitShift() } : {}),
          ...detectOverflowOptions,
        }),
      h.avoidCollisions && fui.flip({ ...detectOverflowOptions }),
      fui.size({
        ...detectOverflowOptions,
        apply: ({ availableWidth, availableHeight }: any) => {
          available = { width: availableWidth, height: availableHeight };
        },
      }),
      arrowEl && fui.arrow({ element: arrowEl, padding: h.arrowPadding }),
      radixTransformOrigin({ arrowWidth, arrowHeight }),
    ].filter(Boolean),
  });
  const [side, align = 'center'] = result.placement.split('-');
  const arrowData = result.middlewareData.arrow;
  const origin = result.middlewareData.transformOrigin;
  return {
    placement: { side, align },
    position: { x: round(result.x), y: round(result.y) },
    available: { width: round(available.width), height: round(available.height) },
    arrow: {
      x: arrowData?.x == null ? null : round(arrowData.x),
      y: arrowData?.y == null ? null : round(arrowData.y),
      centered: arrowData?.centerOffset === 0,
      transformOrigin: roundLengths(`${origin.x} ${origin.y}`),
    },
  };
}

// ---- The histories. ----

/** A length in quarter pixels between `min` and `max`. */
const quarter = (min: number, max: number) =>
  fc.integer({ min: min * 4, max: max * 4 }).map(
    (q) => q / 4,
    (v) => {
      if (typeof v !== 'number' || !Number.isInteger(v * 4)) throw new Error('not a quarter pixel');
      return v * 4;
    },
  );

const arbitrary: fc.Arbitrary<History> = fc.record({
  view: fc.record({ width: quarter(200, 1600), height: quarter(200, 1200) }),
  anchor: fc.record({ x: quarter(-100, 1700), y: quarter(-100, 1300), width: quarter(0, 300), height: quarter(0, 200) }),
  content: fc.record({ width: quarter(1, 600), height: quarter(1, 600) }),
  side: fc.constantFrom<Side>('top', 'right', 'bottom', 'left'),
  align: fc.constantFrom<Align>('start', 'center', 'end'),
  sideOffset: quarter(-10, 40),
  alignOffset: quarter(-40, 40),
  avoidCollisions: fc.boolean(),
  collisionPadding: fc.oneof(
    quarter(0, 30),
    fc.record(
      { top: quarter(0, 30), right: quarter(0, 30), bottom: quarter(0, 30), left: quarter(0, 30) },
      { requiredKeys: [] },
    ),
  ),
  sticky: fc.constantFrom<'partial' | 'always'>('partial', 'always'),
  rtl: fc.boolean(),
  arrow: fc.option(fc.record({ width: quarter(1, 30), height: quarter(1, 20) }), { nil: null }),
  arrowPadding: quarter(0, 20),
});

const STATES = ['flipped', 'shifted', 'realigned', 'arrow-clamped', 'rtl-aligned'] as const;

/** Which situations the history put Floating UI in, from the model's answer. */
function reached(h: History, _trace: ReadonlyArray<Observation>, e: Expected): string[] {
  const out: string[] = [];
  if (e.placement.side !== h.side) out.push('flipped');
  if (e.placement.align !== h.align) out.push('realigned');
  if (h.arrow && !e.arrow.centered) out.push('arrow-clamped');
  if (h.rtl && h.align !== 'center' && (h.side === 'top' || h.side === 'bottom')) out.push('rtl-aligned');
  // shifted: the content does not start where its align puts it, before any flip.
  if (h.avoidCollisions && e.placement.side === h.side) {
    const vertical = h.side === 'top' || h.side === 'bottom';
    const start = vertical ? h.anchor.x : h.anchor.y;
    const size = vertical ? h.anchor.width : h.anchor.height;
    const own = vertical ? h.content.width : h.content.height;
    const a = h.rtl && vertical && h.align !== 'center' ? (h.align === 'start' ? 'end' : 'start') : h.align;
    const offset = h.align === 'center' ? 0 : (h.align === 'end' ? -1 : 1) * h.alignOffset * (h.rtl && vertical ? -1 : 1);
    const natural = (a === 'start' ? start : a === 'end' ? start + size - own : start + size / 2 - own / 2) + offset;
    if (Math.abs(natural - (vertical ? e.position.x : e.position.y)) > 0.001) out.push('shifted');
  }
  return out;
}

const constructed = [
  {
    name: 'a bottom popover at the bottom edge',
    enters: ['flipped'],
    build: (g: History): History => ({
      ...g,
      view: { width: 800, height: 600 },
      anchor: { x: 300, y: 560, width: 80, height: 30 },
      content: { width: 200, height: 120 },
      side: 'bottom',
      align: 'center',
      avoidCollisions: true,
      collisionPadding: 0,
      sideOffset: 4,
      arrow: null,
    }),
  },
  {
    name: 'a wide bottom-start popover at the right edge',
    enters: ['shifted'],
    build: (g: History): History => ({
      ...g,
      view: { width: 800, height: 600 },
      anchor: { x: 700, y: 100, width: 60, height: 30 },
      content: { width: 300, height: 120 },
      side: 'bottom',
      align: 'start',
      alignOffset: 0,
      rtl: false,
      avoidCollisions: true,
      collisionPadding: 8,
      arrow: null,
    }),
  },
  {
    name: 'a bottom-start popover whose anchor hangs past the right edge',
    enters: ['realigned'],
    build: (g: History): History => ({
      ...g,
      view: { width: 800, height: 600 },
      anchor: { x: 820, y: 100, width: 60, height: 30 },
      content: { width: 300, height: 100 },
      side: 'bottom',
      align: 'start',
      alignOffset: 0,
      sideOffset: 4,
      rtl: false,
      sticky: 'partial',
      avoidCollisions: true,
      collisionPadding: 0,
      arrow: null,
    }),
  },
  {
    name: 'an arrow whose anchor is pushed off screen',
    enters: ['arrow-clamped'],
    build: (g: History): History => ({
      ...g,
      view: { width: 800, height: 600 },
      anchor: { x: -60, y: 100, width: 40, height: 30 },
      content: { width: 200, height: 100 },
      side: 'bottom',
      align: 'center',
      sticky: 'always',
      avoidCollisions: true,
      collisionPadding: 0,
      arrow: { width: 10, height: 5 },
      arrowPadding: 0,
    }),
  },
  {
    name: 'a right-to-left top-start popover',
    enters: ['rtl-aligned'],
    build: (g: History): History => ({
      ...g,
      view: { width: 800, height: 600 },
      anchor: { x: 300, y: 300, width: 100, height: 30 },
      content: { width: 180, height: 80 },
      side: 'top',
      align: 'start',
      rtl: true,
      avoidCollisions: true,
      collisionPadding: 0,
    }),
  },
];

// ---- The driver and the checks. ----

async function driver(h: History, observe: (checkpoint: string, value: unknown) => void) {
  let p: any;
  try {
    p = await computePlacement({
      anchor: h.anchor,
      content: h.content,
      view: h.view,
      side: h.side,
      align: h.align,
      sideOffset: h.sideOffset,
      alignOffset: h.alignOffset,
      avoidCollisions: h.avoidCollisions,
      collisionPadding: h.collisionPadding,
      sticky: h.sticky,
      rtl: h.rtl,
      arrow: h.arrow,
      arrowPadding: h.arrowPadding,
    });
    observe('placement', { side: p.side, align: p.align });
    observe('position', { x: round(p.x), y: round(p.y) });
    observe('available', { width: round(p.availableWidth), height: round(p.availableHeight) });
    observe('arrow', {
      x: p.arrowX == null ? null : round(p.arrowX),
      y: p.arrowY == null ? null : round(p.arrowY),
      centered: !p.cannotCenterArrow,
      transformOrigin: roundLengths(p.transformOrigin),
    });
  } catch (error) {
    // A production error, or a result missing what Radix publishes, is an observation the
    // check rejects.
    observe('error', error instanceof Error ? { name: error.name, message: error.message } : String(error));
  }
}

const valueAt = (obs: ReadonlyArray<Observation>, checkpoint: string) =>
  obs.find((o) => o.checkpoint === checkpoint)?.value;

function checkOf(checkpoint: keyof Expected, law: string) {
  return (_h: History, obs: ReadonlyArray<Observation>, e: Expected) =>
    differs('error', law, valueAt(obs, 'error'), undefined, 'computePlacement threw') ??
    differs(checkpoint, law, valueAt(obs, checkpoint), e[checkpoint]) ??
    pass;
}

const histories = {
  arbitrary,
  states: [...STATES],
  runs: 100,
  fixedSeeds: [20261210],
  constructed,
};

const swap = (trace: ReadonlyArray<Observation>, checkpoint: string, f: (v: any) => unknown) =>
  trace.map((o) => (o.checkpoint === checkpoint ? { ...o, value: f(o.value) } : o));
const OPPOSITE: Record<string, string> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

oracleProperty<History, Expected>({
  id: 'radix-popper-placement',
  owns: ['packages/react/src/radix/popper.js#computePlacement'],
  law: {
    statement:
      "For every anchor, content box, viewport and Radix Popper prop set, computePlacement's side and align equal the final placement Floating UI gives Radix (data-side / data-align).",
    authority:
      "@radix-ui/react-popper 1.4 PopperContent (useFloating, strategy 'fixed', middleware offset, shift, flip, size, arrow, transformOrigin) on @floating-ui/core 1.8; popper.js promises to decide the side 'as Floating UI does'.",
    limits: 'No hide middleware or collisionBoundary (refused on native); quarter-pixel boxes; no viewport scroll or scale.',
  },
  histories,
  model: (h) => model(h),
  reached,
  driver,
  check: checkOf('placement', 'placement'),
  calibrations: [
    {
      name: 'never flips',
      law: 'placement',
      history: { constructed: 'a bottom popover at the bottom edge' },
      corrupt: (trace) => swap(trace, 'placement', (v) => ({ ...v, side: OPPOSITE[v.side] })),
    },
  ],
});

oracleProperty<History, Expected>({
  id: 'radix-popper-position',
  owns: ['packages/react/src/radix/popper.js#computePlacement'],
  law: {
    statement:
      "For every anchor, content box, viewport and Radix Popper prop set, computePlacement's x and y equal Floating UI's computePosition x and y for Radix's middleware, to 1/1000 px.",
    authority:
      "@radix-ui/react-popper 1.4 PopperContent on @floating-ui/core 1.8 (strategy 'fixed'); the native content must land where Chromium puts it.",
    limits: 'No hide middleware or collisionBoundary; quarter-pixel boxes; no viewport scroll or scale; Radix rounds to device pixels when painting, which is not modelled.',
  },
  histories,
  model: (h) => model(h),
  reached,
  driver,
  check: checkOf('position', 'position'),
  calibrations: [
    {
      name: 'ignores the shift',
      law: 'position',
      history: { constructed: 'a wide bottom-start popover at the right edge' },
      corrupt: (trace, h) => swap(trace, 'position', (v) => ({ ...v, x: h.anchor.x })),
    },
  ],
});

oracleProperty<History, Expected>({
  id: 'radix-popper-available-size',
  owns: ['packages/react/src/radix/popper.js#computePlacement'],
  law: {
    statement:
      "For every anchor, content box, viewport and Radix Popper prop set, computePlacement's availableWidth and availableHeight equal what Floating UI's size() passes to Radix (--radix-popper-available-width/height).",
    authority: '@radix-ui/react-popper 1.4 PopperContent size({ ...detectOverflowOptions, apply }) on @floating-ui/core 1.8.',
    limits: 'No collisionBoundary; quarter-pixel boxes; no viewport scroll or scale.',
  },
  histories,
  model: (h) => model(h),
  reached,
  driver,
  check: checkOf('available', 'available size'),
  calibrations: [
    {
      name: 'reports the whole viewport',
      law: 'available size',
      history: { constructed: 'a bottom popover at the bottom edge' },
      corrupt: (trace, h) => swap(trace, 'available', () => ({ width: h.view.width, height: h.view.height })),
    },
  ],
});

oracleProperty<History, Expected>({
  id: 'radix-popper-arrow',
  owns: ['packages/react/src/radix/popper.js#computePlacement'],
  law: {
    statement:
      "For every anchor, content box, viewport, arrow box and Radix Popper prop set, computePlacement's arrow offsets, whether the arrow is centred, and transform origin equal Floating UI's arrow() data and Radix's transformOrigin middleware.",
    authority: '@radix-ui/react-popper 1.4 PopperContent arrow({ element, padding: arrowPadding }) and transformOrigin({ arrowWidth, arrowHeight }) on @floating-ui/core 1.8.',
    limits: 'No hide middleware; quarter-pixel boxes; no viewport scroll or scale.',
  },
  histories,
  model: (h) => model(h),
  reached,
  driver,
  check: checkOf('arrow', 'arrow'),
  calibrations: [
    {
      name: 'always centres the arrow',
      law: 'arrow',
      history: { constructed: 'an arrow whose anchor is pushed off screen' },
      corrupt: (trace) => swap(trace, 'arrow', (v) => ({ ...v, centered: true })),
    },
  ],
});
