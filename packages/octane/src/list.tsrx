import { useState, useEffect, useLayoutEffect, useRef } from 'octane';
import { octaneStyle } from './style.js';
import { host } from '@bake-native/core';
import { virtualFirst, virtualPool, virtualSlotRow } from '@bake-native/core/host';

// Virtual list: only the rows in (and one viewport around) the visible part of the document are
// rendered. Rows sit in fixed slots (`index % pool`), so scrolling rebinds a slot to another
// index (prop updates) instead of creating, destroying or moving hosts, and every row is
// absolutely positioned, so a scroll step lays out only the rebound rows.
//
// On native the host recycles the slots itself. The container carries the list's
// shape (`data-bake-virtual`) and every slot its number (`data-bake-slot`); the core sends them as
// the virtual window record and the host moves each slot to the row it will show in the frame
// of the scroll (virtual-window.js, the same formula as here), before JS answers. JS then only
// fills the content. Every slot of the pool is always rendered (a row past the end is not), so
// the host always has the views to move.
//
//   import { List } from '@bake-native/octane';
//   <List data={coins} itemHeight={64} renderItem={({ item }) => <Row coin={item} />} />
//
// Rows must be `itemHeight` tall. A row component keeps its state across the items its slot
// shows (as with recycling lists): keep per-item state in the items.
//
// Page scrolling: one column of rows of one fixed height in the page scroll. Rows of different
// heights, a list inside an inner scroll container and grids fail the native build
// (fail-closed.ts, bake_core::virtual_list); a row height that is not a positive number throws
// here on every target.
const WEB = import.meta.env.BAKE_TARGET === 'web';

function scrollAreaStyle(style) {
  if (typeof style === 'string') return 'position:relative;overflow-y:auto;' + style;
  return { position: 'relative', overflowY: 'auto', ...style };
}

// Each slot owns its row update. Scrolling past one row should not run every
// other slot's renderItem. Parent renders still pass through the current items and callback.
function VirtualSlot(props) @{
  const slot = props.slot;
  const window = props.window;
  const row = () => virtualSlotRow(window.first, slot, window.pool);
  const [, setIndex] = useState(row());
  useEffect(() => {
    window.slots.set(slot, setIndex);
    setIndex(row());
    return () => { window.slots.delete(slot); };
  }, []);
  const i = row();
  const h = props.itemHeight;
  const previous = useRef(null);
  if (!previous.current || previous.current.index !== i || previous.current.height !== h) {
    previous.current = { index: i, height: h, style: {
      position: 'absolute', left: '0px', right: '0px', top: i * h + 'px', height: h + 'px',
    } };
  }
  @if (i < props.data.length) {
    <div data-bake-slot={slot} style={previous.current.style}>
      {props.renderItem({ item: props.data[i], index: i })}
    </div>
  }
}

function NativeVirtualSlot(props) @{
  const slot = props.slot;
  const h = props.itemHeight;
  const slotStyleRef = useRef(null);
  if (!slotStyleRef.current || slotStyleRef.current.height !== h + 'px') {
    slotStyleRef.current = { width: '100%', height: h + 'px' };
  }
  const [index, setIndex] = useState(props.positions[slot] ?? slot);
  useLayoutEffect(() => {
    props.binders[slot] = setIndex;
    const latest = props.positions[slot];
    if (latest !== undefined) setIndex(latest);
    return () => {
      if (props.binders[slot] === setIndex) props.binders[slot] = undefined;
    };
  }, []);
  const content = index >= 0 && index < props.data.length ? props.renderItem({ item: props.data[index], index }) : null;
  <div style={slotStyleRef.current}>{content}</div>
}

function NativeSignalSlot(props) @{
  const slot = props.slot;
  const h = props.itemHeight;
  const slotStyleRef = useRef(null);
  if (!slotStyleRef.current || slotStyleRef.current.height !== h + 'px') {
    slotStyleRef.current = { width: '100%', height: h + 'px' };
  }
  const registerRef = useRef(null);
  if (!registerRef.current) {
    registerRef.current = (fn) => {
      props.binders[slot] = fn;
      const latest = props.positions[slot];
      if (latest !== undefined && latest !== slot) fn(latest);
      return () => {
        if (props.binders[slot] === fn) props.binders[slot] = undefined;
      };
    };
  }
  const initial = props.positions[slot] ?? slot;
  <div style={slotStyleRef.current}>{props.renderSlot(initial, registerRef.current, slot)}</div>
}

// Keep a distinct internal name so the native build checker can identify this component
// after bundling without matching an app's own function named List.
export function BakeList(props) @{
  const n = props.data.length;
  const h = props.itemHeight;
  if (typeof h !== 'number' || !(h > 0) || !Number.isFinite(h)) {
    throw new Error('List: itemHeight must be a positive number');
  }
  const overscan = props.overscan ?? 1;
  const [poolSize, setPoolSize] = useState(props.initialCount ?? props.poolSize ?? 24);
  const windowState = useRef(null);
  if (!windowState.current) windowState.current = { first: 0, pool: poolSize, slots: new Map() };
  const win = windowState.current;
  const top = useRef(0);
  const view = useRef({ y: 0, height: 0 });
  const el = useRef(null);
  const binders = useRef(null);
  if (!binders.current) binders.current = [];
  const positions = useRef(null);
  if (!positions.current) positions.current = [];
  const onBindRef = useRef(null);
  if (!onBindRef.current) {
    onBindRef.current = (e) => {
      positions.current[e.slot] = e.position;
      const fn = binders.current[e.slot];
      if (fn) fn(e.position);
    };
  }
  const style = octaneStyle(props.style);
  const useNativeList = !WEB && Boolean(style);
  const scrollInside = WEB && Boolean(style);
  const className = props.class ?? props.className;

  const update = () => {
    const v = view.current;
    // The viewport height is not known yet (native: onLayout can run before the host's first
    // viewport event). The pool only grows, so sizing it for a guess would keep extra rows for
    // good: keep the initial window until the real height arrives.
    if (!(v.height > 0)) return;
    const pool = virtualPool(v.height, h, overscan, win.pool);
    const first = virtualFirst(v.y, top.current, v.height, h, overscan, props.data.length, pool);
    const oldFirst = win.first;
    const oldPool = win.pool;
    if (first === oldFirst && pool === oldPool) return;
    win.first = first;
    win.pool = pool;
    if (pool !== oldPool) setPoolSize(pool);
    for (const [slot, setIndex] of win.slots) {
      const index = virtualSlotRow(first, slot, pool);
      if (index !== virtualSlotRow(oldFirst, slot, oldPool)) setIndex(index);
    }
  };

  useEffect(() => {
    if (useNativeList) return;
    if (WEB) {
      const node = el.current;
      const scroller = scrollInside ? node : window;
      const onScroll = () => {
        if (scrollInside) {
          top.current = 0;
          view.current = { y: node.scrollTop, height: node.clientHeight };
        } else {
          top.current = node.getBoundingClientRect().top + window.scrollY;
          view.current = { y: window.scrollY, height: window.innerHeight };
        }
        update();
      };
      onScroll();
      scroller.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll);
      return () => {
        scroller.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onScroll);
      };
    }
    // A stationary page has a viewport before it sends its first scroll event.
    if (!view.current.height) view.current.height = globalThis.__bnViewport?.height ?? 0;
    update();
    return host.on('scroll', (v) => {
      view.current = v;
      update();
    });
  }, [useNativeList, scrollInside, h, overscan, n]);

  // Slot s shows the index in [first, first + pool) congruent to s modulo the pool, in slot
  // order. The pool's spare slots are already bound to the next rows.
  const slots = [];
  for (let slot = 0; slot < Math.min(n, poolSize); slot++) slots.push(slot);

  @if (useNativeList) {
    <bake-list
      listItemCount={n}
      listItemHeight={h}
      style={style}
      class={className}
      onBind={onBindRef.current}
    >
      @for (const slot of slots; key slot) {
        @if (props.renderSlot) {
          <NativeSignalSlot
            slot={slot}
            binders={binders.current}
            positions={positions.current}
            itemHeight={h}
            renderSlot={props.renderSlot}
          />
        } @else {
          <NativeVirtualSlot
            slot={slot}
            binders={binders.current}
            positions={positions.current}
            data={props.data}
            itemHeight={h}
            renderItem={props.renderItem}
          />
        }
      }
    </bake-list>
  } @else {
    <div
      ref={el}
      class={className}
      style={scrollInside ? scrollAreaStyle(style) : { position: 'relative', height: n * h + 'px' }}
      data-bake-virtual={h + ' ' + n + ' ' + poolSize + ' ' + overscan}
      onLayout={(e) => {
        top.current = e.y + view.current.y;
        update();
      }}
    >
      @if (scrollInside) {
        <div style={{ height: n * h + 'px', width: '1px' }} aria-hidden="true" />
      }
      @for (const slot of slots; key slot) {
        <VirtualSlot slot={slot} window={win} data={props.data} itemHeight={h} renderItem={props.renderItem} />
      }
    </div>
  }
}
