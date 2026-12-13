import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createSignalViewRefs } from './signal/view-ref.js';
import { transform } from './transform.js';
import { viewRef, viewRefCallback, writtenStyle } from './view-ref.js';

test('a signal ref reuses the bound translation until the native handle changes and drops writes after removal', () => {
  const calls = [];
  const node = { handle: 7, destroyed: false };
  const nodes = new Map([[100, node]]);
  const refs = createSignalViewRefs({
    nodes,
    scheduleDirectCommit: () => calls.push('commit'),
    bn: {
      translate: assert.fail,
      bindTranslation(handle) {
        calls.push(['bind', handle]);
        return (x, y) => {
          calls.push([handle, x, y]);
          return handle === 7;
        };
      },
    },
  });
  const el = { id: 100 };
  const ref = refs.ref(el);
  assert.equal(refs.ref(el), ref);
  ref.setTransform(8, -4);
  ref.setTransform(transform().translate(-2.5, 3.125));
  node.handle = 9;
  ref.setTransform(0, 0);
  node.destroyed = true;
  nodes.delete(100);
  assert.equal(ref.setTransform(1, 2), false);
  assert.deepEqual(calls, [['bind', 7], [7, 8, -4], [7, -2.5, 3.125], ['bind', 9], [9, 0, 0], 'commit']);
});

test('numeric translations replace a composed transform and preserve fractional coordinates', () => {
  const style = {};
  const web = viewRef({ style });
  web.setTransform(transform().rotate(90));
  web.setTransform(-2.5, 3.125);
  assert.deepEqual(style, { transform: 'translate(-2.5px, 3.125px)' });
});

test('arguments are checked on every target before anything is written', () => {
  const native = createSignalViewRefs({}).ref({ id: 100 });
  const style = {};
  const web = viewRef({ style });
  for (const ref of [native, web]) {
    assert.throws(() => ref.setTransform('translate(1px, 2px)'), /setTransform takes a transform\(\) value/);
    assert.throws(() => ref.setTransform(transform().translate(NaN, 0)), /finite numbers/);
    assert.throws(() => ref.setTransform(0, Infinity), /finite numbers/);
    assert.throws(() => ref.setTransform(NaN, 0), /finite numbers/);
    assert.throws(() => ref.setTransform(0, null), /finite numbers/);
    assert.throws(() => ref.setOpacity(2), /from 0 to 1/);
    assert.throws(() => ref.setOpacity('0.5'), /from 0 to 1/);
  }
  assert.deepEqual(style, {});
});

test("web: the ref writes the element's inline style", () => {
  const el = { style: {} };
  const ref = viewRef(el);
  assert.equal(viewRef(el), ref, 'one ref per element');
  ref.setTransform(transform().translate(10, 20).rotate(30).scale(0.5));
  ref.setOpacity(0.25);
  assert.deepEqual(el.style, { transform: 'translate(10px, 20px) rotate(30deg) scale(0.5)', opacity: '0.25' });
});

test('the host ref gives a ref object, a callback or an array of them the ViewRef, and takes it back', () => {
  const el = { style: {} };
  const object = { current: null };
  const host = viewRefCallback(object);
  assert.equal(viewRefCallback(object), host, 'one host ref per ref: the renderer keeps it attached');
  const detach = host(el);
  assert.equal(object.current, viewRef(el));
  detach();
  assert.equal(object.current, null);

  const seen = [];
  viewRefCallback((view) => {
    seen.push(view);
  })(el)();
  assert.deepEqual(seen, [viewRef(el), null]);

  let cleaned = 0;
  const calls = [];
  viewRefCallback((view) => {
    calls.push(view);
    return () => {
      cleaned++;
    };
  })(el)();
  assert.deepEqual([calls, cleaned], [[viewRef(el)], 1], 'a callback that returns its cleanup is not called with null');

  const second = { current: null };
  const both = viewRefCallback([object, undefined, [second]])(el);
  assert.deepEqual([object.current, second.current], [viewRef(el), viewRef(el)]);
  both();
  assert.deepEqual([object.current, second.current], [null, null]);
});

test('a native bundle built without the writer fails the write with the reason', () => {
  assert.equal(globalThis.__bakeViewRefs, undefined);
  const ref = viewRef({ id: 100 });
  assert.throws(() => ref.setTransform(transform().translate(1, 0)), /built without View refs.*\.setTransform\(/);
  assert.throws(() => ref.setOpacity(1), /built without View refs/);
});

test('a written View is a stacking context: object and text styles', () => {
  assert.deepEqual(writtenStyle({ width: 4 }), { isolation: 'isolate', width: 4 });
  assert.deepEqual(writtenStyle(undefined), { isolation: 'isolate' });
  assert.deepEqual(writtenStyle({ isolation: 'auto' }), { isolation: 'auto' });
  assert.equal(writtenStyle('width: 4px'), 'isolation:isolate;width: 4px');
});
