import assert from 'node:assert/strict';
import { afterEach, test, vi } from 'vitest';
import { group, registerWebModule, route, setScreenGroup } from '@bake-native/core';
import { createScreenHost } from '@bake-native/screens';
import { createRouter } from './history.js';

const component = () => null;
const home = route('/', { component });
const photo = route('/photo/$id', { component, defaultSearch: { tab: 'info' } });

afterEach(() => vi.unstubAllGlobals());

test('changing groups shows the new root even before the host layout effect runs', () => {
  const router = createRouter([group('guest', [home]), group('member', [photo])]);
  const host = createScreenHost(router.read());
  const disconnect = router.connect(() => {});
  try {
    setScreenGroup('member');
    const [slot] = host.slots(host.initial, router.read());
    assert.equal(slot.id, host.initial[0].id);
    assert.equal(slot.screen.route.path, '/photo/$id');
  } finally {
    disconnect();
  }
});

test('two visits to the same photo survive a native back with separate state and transitions', () => {
  const router = createRouter([home, photo]);
  const root = router.read()[0];
  const params = { id: '42' };
  router.push('/photo/$id', {
    params,
    search: { tab: 'comments' },
    transition: { template: 'zoom', context: { sourceId: 'coast' } },
  });
  const first = router.read()[1];
  router.push('/photo/$id', { params });
  const second = router.read()[2];
  params.id = '43';
  assert.notEqual(first.key, second.key);
  assert.equal(first.route.params.id, '42');
  assert.equal(first.route.search.tab, 'comments');
  assert.equal(first.template, 'zoom');
  assert.equal(first.context.sourceId, 'coast');
  assert.equal(second.route.search.tab, 'info');
  assert.equal(second.template, undefined);
  router.dismiss(second.key);
  router.dismiss(second.key);
  assert.deepEqual(router.read(), [root, first]);
  router.back();
  router.back();
  assert.deepEqual(router.read(), [root]);
  assert.equal(router.canGoBack(), false);
});

test('a late dismissal removes just that visit and cannot pop a replacement', () => {
  const router = createRouter([home, photo]);
  router.push('/photo/$id', { params: { id: '1' } });
  const old = router.read()[1];
  router.push('/photo/$id', { params: { id: '2' } });
  const top = router.read()[2];
  router.dismiss(old.key);
  assert.equal(router.read()[1], top);
  router.replace('/photo/$id', { params: { id: '3' } });
  router.dismiss(top.key);
  assert.equal(router.read().length, 2);
  assert.equal(router.read()[1].route.params.id, '3');
  router.back();
  assert.equal(router.read()[0].route.path, '/');
});

test('a cold launch has one visit and its host parameters never leak into later visits', () => {
  vi.stubGlobal('__bnScreen', '/photo/$id');
  vi.stubGlobal('__bnScreenParams', { 'params.id': '7', 'search.tab': 'album' });
  const router = createRouter([home, photo]);
  assert.equal(router.canGoBack(), false);
  assert.deepEqual(router.read()[0].route.params, { id: '7' });
  assert.equal(router.read()[0].route.search.tab, 'album');
  router.push('/photo/$id', { params: { id: '8' } });
  assert.equal(router.read()[1].route.search.tab, 'info');
  assert.throws(() => router.push('/photo/$id'), /id/);
  assert.throws(() => router.replace('/missing'), /missing/);
  assert.equal(router.read()[1].route.params.id, '8');
});

test('pop publishes one shorter stack and popToTop preserves the original root', () => {
  const router = createRouter([home, photo]);
  const publish = vi.fn();
  const disconnect = router.connect(publish);
  try {
    const root = router.read()[0];
    for (const id of ['1', '2', '3']) router.push('/photo/$id', { params: { id } });
    const first = router.read()[1];
    publish.mockClear();
    for (const count of [0, -1, 1.5, NaN, Infinity]) router.pop(count);
    assert.equal(publish.mock.calls.length, 0);
    router.pop(2);
    assert.deepEqual(router.read(), [root, first]);
    assert.equal(router.canGoBack(), true);
    assert.equal(publish.mock.calls.length, 1);
    router.pop();
    assert.equal(router.canGoBack(), false);
    router.popToTop();
    router.pop(99);
    assert.equal(publish.mock.calls.length, 2);
    router.push('/');
    router.push('/');
    router.popToTop();
    assert.equal(router.read().length, 1);
    assert.equal(router.read()[0], root);
    router.push('/');
    router.pop(99);
    assert.deepEqual(router.read(), [root]);
  } finally {
    disconnect();
  }
});

test('reset validates before replacing the whole stack with a fresh visit', () => {
  const router = createRouter([home, photo]);
  router.push('/photo/$id', { params: { id: '42' }, search: { tab: 'comments' } });
  const before = router.read();
  assert.throws(() => router.reset('/photo/$id'), /id/);
  assert.equal(router.read(), before);
  router.reset('/photo/$id', { params: { id: '42' } });
  router.dismiss(before[1].key);
  router.back();
  const [root] = router.read();
  assert.equal(router.canGoBack(), false);
  assert.notEqual(root.key, before[1].key);
  assert.equal(root.route.params.id, '42');
  assert.equal(root.route.search.tab, 'info');
});

test('a cancelled native entry still applies a replacement and drains a reset to the new root', () => {
  const push = vi.fn(() => true);
  const pop = vi.fn();
  registerWebModule('BakeNativeScreen', { push, pop, reset() {} });
  const router = createRouter([home, photo]);
  const host = createScreenHost(router.read());
  let pages = host.initial;
  const dispose = host.connect((next) => {
    pages = next;
  });
  const disconnect = router.connect((screens) => host.update(screens, router.dismiss));
  function event(name, id) {
    for (const listener of globalThis.__bakeHostListeners.get('BakeNativeScreen.' + name)) listener(id);
  }
  try {
    router.push('/photo/$id', { params: { id: '1' } });
    const first = pages.at(-1).id;
    router.replace('/photo/$id', { params: { id: '2' } });
    event('popped', first);
    assert.equal(push.mock.calls.length, 2);
    assert.equal(pages.at(-1).screen, router.read()[1]);
    const second = pages.at(-1).id;
    event('entered', second);
    router.push('/');
    const third = pages.at(-1).id;
    router.reset('/photo/$id', { params: { id: '3' } });
    assert.equal(router.canGoBack(), false);
    event('popped', third);
    event('popped', third);
    assert.equal(pop.mock.calls.length, 1);
    event('popped', second);
    assert.deepEqual(
      pages.map((p) => p.screen),
      router.read(),
    );
    assert.equal(pages[0].screen.route.params.id, '3');
  } finally {
    disconnect();
    dispose();
  }
});

test('switching groups drops the private history and rejects navigation into the old group', () => {
  const router = createRouter([group('member', [home, photo]), group('guest', [route('/login', { component })])]);
  const unsubscribe = router.connect(() => {});
  try {
    router.push('/photo/$id', { params: { id: '1' } });
    setScreenGroup('guest');
    assert.equal(router.read()[0].route.path, '/login');
    assert.equal(router.canGoBack(), false);
    assert.throws(() => router.push('/'), /group/);
    assert.throws(() => router.reset('/'), /group/);
  } finally {
    unsubscribe();
  }
});
