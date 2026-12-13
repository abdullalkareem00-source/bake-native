// node --test packages/core/src/close-watcher.test.ts
// CloseWatcher on native targets (close-watcher.js): what it posts to the core's close-request
// stack and the events a close request fires, against the HTML Standard's algorithms.
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { installCloseWatcher } from './close-watcher.js';

function sandbox() {
  const posts = [];
  const g = {};
  const request = installCloseWatcher(g, (channel, json) => posts.push([channel, JSON.parse(json)]));
  return { g, posts, request };
}

test('a watcher joins the stack when created and leaves it when destroyed', () => {
  const { g, posts } = sandbox();
  const w = new g.CloseWatcher();
  assert.deepEqual(posts, [['closeWatcher', { id: 1, op: 'add' }]]);
  w.destroy();
  w.destroy();
  assert.deepEqual(posts.slice(1), [['closeWatcher', { id: 1, op: 'remove' }]], 'once');
  // Not enumerable, as a Web IDL interface on the global.
  assert.ok(!Object.keys(g).includes('CloseWatcher'));
});

test('a close request fires cancel then close, and the watcher is gone', () => {
  const { g, posts, request } = sandbox();
  const w = new g.CloseWatcher();
  const seen = [];
  w.oncancel = (e) => seen.push(['cancel', e.cancelable, e.target === w]);
  w.addEventListener('close', (e) => seen.push(['close', e.cancelable]));
  request(1);
  assert.deepEqual(seen, [
    ['cancel', true, true],
    ['close', false],
  ]);
  assert.deepEqual(posts.at(-1), ['closeWatcher', { id: 1, op: 'remove' }]);
  request(1);
  assert.equal(seen.length, 2, 'a destroyed watcher hears nothing more');
});

test('cancel is always cancelable: preventDefault keeps the watcher', () => {
  const { g, posts, request } = sandbox();
  const w = new g.CloseWatcher();
  let closes = 0;
  w.addEventListener('cancel', (e) => e.preventDefault());
  w.onclose = () => closes++;
  request(1);
  request(1);
  assert.equal(closes, 0);
  assert.equal(posts.length, 1, 'still on the stack');
  w.close();
  assert.equal(closes, 1, 'close() skips cancel');
});

test('requestClose() runs the same steps; close() inside cancel does not recurse', () => {
  const { g } = sandbox();
  const w = new g.CloseWatcher();
  const seen = [];
  w.oncancel = () => {
    seen.push('cancel');
    w.requestClose();
  };
  w.onclose = () => seen.push('close');
  w.requestClose();
  assert.deepEqual(seen, ['cancel', 'close']);
});

test('an AbortSignal destroys the watcher; an aborted one never joins', () => {
  const { g, posts } = sandbox();
  const listeners = [];
  const signal = { aborted: false, addEventListener: (type, fn) => listeners.push(fn) };
  new g.CloseWatcher({ signal });
  listeners.forEach((fn) => fn());
  assert.deepEqual(posts, [
    ['closeWatcher', { id: 1, op: 'add' }],
    ['closeWatcher', { id: 1, op: 'remove' }],
  ]);
  new g.CloseWatcher({ signal: { aborted: true } });
  assert.equal(posts.length, 2);
});

test('a request for a watcher JS already destroyed tells the core to drop it', () => {
  const { posts, request } = sandbox();
  request(42);
  assert.deepEqual(posts, [['closeWatcher', { id: 42, op: 'remove' }]]);
});

test('without a core (baking), watchers post nothing', () => {
  const g = {};
  installCloseWatcher(g, null);
  const w = new g.CloseWatcher();
  w.requestClose();
});

test('when given a signalSession, watchers register and unregister on its closeStack', () => {
  const stack = [];
  const signalSession = {
    pushCloseEntry(entry) {
      stack.push(entry);
    },
    removeCloseEntry(entry) {
      const idx = stack.indexOf(entry);
      if (idx >= 0) stack.splice(idx, 1);
    },
  };
  const g = {};
  installCloseWatcher(g, null, signalSession);

  const w1 = new g.CloseWatcher();
  const w2 = new g.CloseWatcher();
  assert.equal(stack.length, 2);
  assert.equal(stack[0].kind, 'watcher');
  assert.equal(stack[1].kind, 'watcher');

  const log = [];
  w2.oncancel = (e) => {
    log.push('w2:cancel');
    e.preventDefault();
  };
  w2.onclose = () => log.push('w2:close');
  w1.onclose = () => log.push('w1:close');

  // Top watcher consumes close request even when cancel prevents default
  assert.equal(stack[stack.length - 1].onRequestClose(), true);
  assert.deepEqual(log, ['w2:cancel']);
  assert.equal(stack.length, 2, 'prevented watcher stays on stack');

  // Closing w2 removes it from closeStack
  w2.close();
  assert.deepEqual(log, ['w2:cancel', 'w2:close']);
  assert.equal(stack.length, 1);

  // Triggering remaining w1 closes and removes it from closeStack
  assert.equal(stack[stack.length - 1].onRequestClose(), true);
  assert.deepEqual(log, ['w2:cancel', 'w2:close', 'w1:close']);
  assert.equal(stack.length, 0);
});
