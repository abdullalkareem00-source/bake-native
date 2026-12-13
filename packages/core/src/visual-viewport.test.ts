// node --test packages/core/src/visual-viewport.test.ts
// visualViewport on the native targets (visual-viewport.js), driven by __bakeVisualViewport.
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { VISUAL_VIEWPORT_EVENT, installVisualViewport } from './visual-viewport.js';

function sandbox(viewport = { width: 393, height: 852, scale: 3 }) {
  const errors = [];
  const hostListeners = new Map();
  const g = {
    __bnViewport: viewport,
    console: { error: (e) => errors.push(e) },
    performance: { now: () => 42.5 },
  };
  const vv = installVisualViewport(g, hostListeners);
  const host = (payload) => {
    for (const fn of hostListeners.get(VISUAL_VIEWPORT_EVENT)) fn(payload);
  };
  return { g, vv, host, errors };
}

test('initial state is deterministic from __bnViewport and ignores DPR scale', () => {
  const { g, vv } = sandbox({ width: 393, height: 852, scale: 3 });
  assert.equal(g.visualViewport, vv);
  assert.ok(!Object.keys(g).includes('visualViewport'), 'installed non-enumerable');
  assert.equal(vv.width, 393);
  assert.equal(vv.height, 852);
  assert.equal(vv.offsetLeft, 0);
  assert.equal(vv.offsetTop, 0);
  assert.equal(vv.pageLeft, 0);
  assert.equal(vv.pageTop, 0);
  assert.equal(vv.scale, 1);

  const empty = sandbox(null);
  assert.equal(empty.vv.width, 0);
  assert.equal(empty.vv.height, 0);
  assert.equal(empty.vv.scale, 1);
});

test('resize and scroll events update state before firing and deduplicate identical payloads', () => {
  const { vv, host } = sandbox({ width: 393, height: 852, scale: 3 });
  const seen = [];
  vv.addEventListener('resize', function (e) {
    seen.push([
      'resize',
      e.target === vv,
      e.currentTarget === vv,
      this === vv,
      vv.width,
      vv.height,
      vv.scale,
      e.timeStamp,
    ]);
  });
  vv.addEventListener('scroll', function (e) {
    seen.push(['scroll', e.target === vv, vv.offsetLeft, vv.offsetTop, vv.pageLeft, vv.pageTop]);
  });

  // Identical to initial: nothing fires.
  host({ width: 393, height: 852, offsetLeft: 0, offsetTop: 0, pageLeft: 0, pageTop: 0, scale: 1 });
  // Invalid payloads are ignored.
  host(null);
  host('bad');
  host([1, 2]);
  assert.deepEqual(seen, []);

  // Keyboard opens (height shrinks): resize only.
  host({ width: 393, height: 520, offsetLeft: 0, offsetTop: 0, pageLeft: 0, pageTop: 0, scale: 1 });
  // Duplicate payload: nothing fires.
  host({ width: 393, height: 520, offsetLeft: 0, offsetTop: 0, pageLeft: 0, pageTop: 0, scale: 1 });
  // Scroll only.
  host({ width: 393, height: 520, offsetLeft: 10, offsetTop: 20, pageLeft: 10, pageTop: 120, scale: 1 });
  // Both resize and scroll: resize fires before scroll, state already updated for both.
  host({ width: 393, height: 852, offsetLeft: 0, offsetTop: 0, pageLeft: 0, pageTop: 0, scale: 1.5 });

  assert.deepEqual(seen, [
    ['resize', true, true, true, 393, 520, 1, 42.5],
    ['scroll', true, 10, 20, 10, 120],
    ['resize', true, true, true, 393, 852, 1.5, 42.5],
    ['scroll', true, 0, 0, 0, 0],
  ]);
});

test('onresize and onscroll DOM event handler attribute semantics', () => {
  const { vv, host } = sandbox();
  assert.equal(vv.onresize, null);
  assert.equal(vv.onscroll, null);
  const events = [];
  const fn = function (e) {
    events.push([e.type, this === vv, vv.height]);
  };
  vv.onresize = fn;
  assert.equal(vv.onresize, fn);
  vv.onscroll = (e) => events.push([e.type, vv.offsetTop]);
  host({ width: 393, height: 500, offsetTop: 12 });
  assert.deepEqual(events, [
    ['resize', true, 500],
    ['scroll', 12],
  ]);
  // Non-function clears handler to null.
  vv.onresize = 'not a function';
  vv.onscroll = 42;
  assert.equal(vv.onresize, null);
  assert.equal(vv.onscroll, null);
  host({ width: 393, height: 852, offsetTop: 0 });
  assert.equal(events.length, 2);
});

test('addEventListener / removeEventListener: capture dedupe, once, handleEvent, snapshot, error isolation', () => {
  const { vv, host, errors } = sandbox();
  const order = [];
  const a = () => order.push('a');
  const b = { handleEvent: () => order.push('b') };
  vv.addEventListener('resize', a);
  vv.addEventListener('resize', a);
  vv.addEventListener('resize', a, true);
  vv.addEventListener('resize', b, { once: true });
  vv.addEventListener('resize', () => {
    throw new Error('boom');
  });
  let stopSecond = true;
  const late = () => order.push('late');
  const tail = () => order.push('tail');
  vv.addEventListener('resize', (e) => {
    order.push('guard');
    vv.addEventListener('resize', late);
    if (stopSecond) {
      vv.removeEventListener('resize', tail);
      e.stopImmediatePropagation();
    }
  });
  vv.addEventListener('resize', tail);

  host({ width: 393, height: 600 });
  assert.deepEqual(order, ['a', 'a', 'b', 'guard']);
  assert.equal(errors.length, 1);

  stopSecond = false;
  vv.removeEventListener('resize', a, { capture: true });
  host({ width: 393, height: 700 });
  assert.deepEqual(order, ['a', 'a', 'b', 'guard', 'a', 'guard', 'late']);
  assert.equal(errors.length, 2);
});

test('unknown event types throw TypeError', () => {
  const { vv } = sandbox();
  assert.throws(() => vv.addEventListener('click', () => {}), {
    name: 'TypeError',
    message: /only 'resize' and 'scroll' events/,
  });
  const noop = () => {};
  assert.throws(() => vv.removeEventListener('wheel', noop), TypeError);
});
