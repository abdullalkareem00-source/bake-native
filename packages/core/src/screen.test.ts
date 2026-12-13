import assert from 'node:assert/strict';
import { test } from 'vitest';
import { NOT_FOUND_SCREEN, group, resolveScreen, route, routeFrameFile } from './screen.js';

test('resolveScreen matches path patterns, extracts $params, checks groups, and handles terminal notFound identically to Rust', () => {
  const manifest = {
    screens: {
      '/photo': { group: null },
      '/thread/new': { group: null },
      '/thread/$id': { group: null },
      '/login': { group: 'guest' },
      '/main': { group: 'auth' },
      '/settings': { group: 'auth' },
      '/telemetry': { group: 'live' },
    },
    defaultScreen: '/login',
    defaultGroup: 'guest',
    groups: {
      guest: { default: '/login' },
      auth: { default: '/main' },
      live: { default: '/telemetry' },
    },
    hasNotFound: true,
  };

  // Cold launch without saved group -> defaultGroup ("guest") -> "/login"
  assert.deepEqual(resolveScreen(null, null, manifest), {
    kind: 'screen',
    screen: '/login',
    group: 'guest',
    allowParams: false,
    pathParams: {},
  });

  // Cold launch with saved group "auth" -> "/main"
  assert.deepEqual(resolveScreen('', 'auth', manifest), {
    kind: 'screen',
    screen: '/main',
    group: 'auth',
    allowParams: false,
    pathParams: {},
  });

  // Exact static `/thread/new` beats dynamic `/thread/$id`
  assert.deepEqual(resolveScreen('/thread/new', 'guest', manifest), {
    kind: 'screen',
    screen: '/thread/new',
    group: 'guest',
    allowParams: true,
    pathParams: {},
  });

  // Dynamic `/thread/42` matches `/thread/$id` and extracts `pathParams.id === '42'`
  assert.deepEqual(resolveScreen('/thread/42', 'guest', manifest), {
    kind: 'screen',
    screen: '/thread/$id',
    group: 'guest',
    allowParams: true,
    pathParams: { id: '42' },
  });

  // Deep link to auth-only "/settings" while in "guest" -> terminal __notFound (404, no params)
  const denied = resolveScreen('/settings', 'guest', manifest);
  assert.equal(denied.kind, 'notFound');
  assert.equal(denied.screen, NOT_FOUND_SCREEN);
  assert.equal(denied.group, 'guest');
  assert.equal(denied.allowParams, false);

  // Deep link to auth-only "/settings" while in "auth" -> allowed
  assert.deepEqual(resolveScreen('settings', 'auth', manifest), {
    kind: 'screen',
    screen: '/settings',
    group: 'auth',
    allowParams: true,
    pathParams: {},
  });

  // Stale saved group falls back safely to defaultGroup ("guest" -> "/login")
  assert.deepEqual(resolveScreen(null, 'removed-group', manifest), {
    kind: 'screen',
    screen: '/login',
    group: 'guest',
    allowParams: false,
    pathParams: {},
  });

  // Without `notFound`: inactive group and unknown path fail closed (`screen: null`)
  const noNf = { ...manifest, hasNotFound: false };
  const errDenied = resolveScreen('/settings', 'guest', noNf);
  assert.equal(errDenied.kind, 'error');
  assert.equal(errDenied.screen, null);
  assert.equal(errDenied.allowParams, false);

  const errUnknown = resolveScreen('/ghost', 'auth', noNf);
  assert.equal(errUnknown.kind, 'error');
  assert.equal(errUnknown.screen, null);
});

test('route() and group() enforce options object with component, separate defaultParams vs defaultSearch, and validate collisions', async () => {
  const g = globalThis as Record<string, any>;
  const mod = await import('./screen.js?dsl-test');
  mod.__resetScreenForTests();
  const Login = () => null;
  const Main = () => null;
  const Live = () => null;
  const LiveBaked = () => null;
  const Photo = () => null;
  const Thread = () => null;
  const NotFound = () => null;
  try {
    // Second argument to route() MUST be an options object (not bare component)
    assert.throws(() => mod.route('/login', Login), TypeError);
    assert.throws(() => mod.route('login', { component: Login }), RangeError);
    assert.throws(() => mod.route('/login/', { component: Login }), RangeError);
    assert.throws(() => mod.route('/a/$id/b/$id', { component: Thread }), RangeError);
    // defaultParams may ONLY contain `$param` names declared in the path (query keys belong in defaultSearch)
    assert.throws(() => mod.route('/photo', { component: Photo, defaultParams: { title: 'Hi' } }), RangeError);
    assert.throws(() => mod.route('/live', { component: Live, bake: 'no' }), TypeError);
    // Structurally conflicting dynamic paths rejected
    assert.throws(
      () =>
        mod.normalizeScreensConfig([
          mod.route('/thread/$id', { component: Thread }),
          mod.route('/thread/$slug', { component: Thread }),
        ]),
      RangeError,
    );

    assert.equal(routeFrameFile('/login'), 'frames/login.baked');
    assert.equal(routeFrameFile('/thread/$id'), 'frames/thread__param_id.baked');
    assert.equal(routeFrameFile('/'), 'frames/__index.baked');

    const norm = mod.normalizeScreensConfig(
      [
        mod.route('/photo', {
          component: Photo,
          defaultSearch: { title: 'Featured', imageUrl: 'https://a.test/1.png' },
        }),
        mod.route('/thread/$id', {
          component: Thread,
          defaultParams: { id: 'demo' },
          defaultSearch: { tab: 'messages' },
        }),
        mod.group('guest', [mod.route('/login', { component: Login })]),
        mod.group('auth', [mod.route('/main', { component: Main })]),
        mod.group(
          'live',
          [
            mod.route('/telemetry', { component: Live }),
            mod.route('/live-baked', { component: LiveBaked }).bake(true),
          ],
          { bake: false },
        ),
      ],
      { notFound: NotFound },
    );

    assert.deepEqual(norm.names, ['/photo', '/thread/$id', '/login', '/main', '/telemetry', '/live-baked']);
    assert.equal(norm.defaultGroup, 'guest');
    assert.equal(norm.defaultName, '/login');
    assert.equal(norm.entryMap['/photo'].group, null);
    assert.equal(norm.entryMap['/login'].group, 'guest');
    assert.equal(norm.entryMap['/main'].group, 'auth');
    assert.equal(norm.entryMap['/telemetry'].bake, false);
    assert.equal(norm.entryMap['/live-baked'].bake, true);
    assert.equal(norm.notFoundComponent, NotFound);
    assert.deepEqual(g.__bnRegisteredScreens.unbaked, ['/telemetry']);
    assert.equal(g.__bnRegisteredScreens.defaultGroup, 'guest');
    assert.deepEqual(JSON.parse(JSON.stringify(g.__bnRegisteredScreens.groups)), {
      guest: { default: '/login' },
      auth: { default: '/main' },
      live: { default: '/telemetry' },
    });
    assert.deepEqual(JSON.parse(JSON.stringify(g.__bnRegisteredScreens.params)), {
      '/thread/$id': ['id'],
    });
    assert.deepEqual(JSON.parse(JSON.stringify(g.__bnRegisteredScreens.search)), {
      '/photo': ['imageUrl', 'title'],
      '/thread/$id': ['tab'],
    });
  } finally {
    mod.__resetScreenForTests();
  }
});

test('setScreenGroup persists synchronously and notifies framework-agnostic subscribers immediately', async () => {
  const g = globalThis as Record<string, any>;
  const mod = await import('./screen.js?group-runtime');
  mod.__resetScreenForTests();
  const Login = () => null;
  const Main = () => null;
  const persisted: string[] = [];
  const events: (string | null)[] = [];
  g.__bnSetScreenGroup = (val: string) => persisted.push(val);
  try {
    const norm = mod.normalizeScreensConfig([
      mod.group('guest', [mod.route('/login', { component: Login })]),
      mod.group('auth', [mod.route('/main', { component: Main })]),
    ]);
    assert.deepEqual(mod.screenGroups(), ['guest', 'auth']);
    assert.equal(mod.screenGroup(), 'guest');
    assert.equal(mod.resolveActiveScreen(norm).screen, '/login');

    const unsub = mod.subscribeScreenGroup((next: string | null) => events.push(next));
    assert.throws(() => mod.setScreenGroup('nope'), RangeError);

    mod.setScreenGroup('auth');
    assert.equal(mod.screenGroup(), 'auth');
    assert.equal(mod.screen(), '/main');
    assert.equal(mod.resolveActiveScreen(norm).screen, '/main');
    assert.deepEqual(persisted, ['auth']);
    assert.deepEqual(events, ['auth']);

    mod.setScreenGroup(null);
    assert.equal(mod.screenGroup(), 'guest');
    assert.equal(mod.screen(), '/login');
    assert.equal(mod.resolveActiveScreen(norm).screen, '/login');
    assert.deepEqual(persisted, ['auth', '']);
    assert.deepEqual(events, ['auth', 'guest']);
    unsub();
  } finally {
    delete g.__bnSetScreenGroup;
    mod.__resetScreenForTests();
  }
});

test('buildRouteParams and buildRouteSearch keep path params and search params collision-free on Frame 0 and runtime', async () => {
  const g = globalThis as Record<string, any>;
  const mod = await import('./screen.js?params-search-split');
  mod.__resetScreenForTests();
  try {
    g.__bakeBakePreview = true;
    assert.deepEqual(mod.buildRouteParams({ id: 'demo' }, false), {
      id: '\u001Ebn:param:params.id\u001Fdemo\u001E',
    });
    assert.deepEqual(mod.buildRouteSearch({ id: 'filter-all', tab: 'messages' }, false), {
      id: '\u001Ebn:param:search.id\u001Ffilter-all\u001E',
      tab: '\u001Ebn:param:search.tab\u001Fmessages\u001E',
    });
    delete g.__bakeBakePreview;

    // Same key `id` in both path (`42`) and search (`filter-99`) never collides!
    g.__bnScreenParams = { 'params.id': '42', 'search.id': 'filter-99', 'search.tab': 'files', extra: 'leak' };
    assert.deepEqual(mod.buildRouteParams({ id: 'demo' }, true), { id: '42' });
    assert.deepEqual(mod.buildRouteSearch({ id: 'filter-all', tab: 'messages' }, true), {
      id: 'filter-99',
      tab: 'files',
    });
    // When allowParams = false (cold launch / notFound), runtime values are dropped!
    assert.deepEqual(mod.buildRouteParams({ id: 'demo' }, false), { id: 'demo' });
    assert.deepEqual(mod.buildRouteSearch({ id: 'filter-all', tab: 'messages' }, false), {
      id: 'filter-all',
      tab: 'messages',
    });
  } finally {
    delete g.__bakeBakePreview;
    delete g.__bnScreenParams;
    mod.__resetScreenForTests();
  }
});

test('screen() reads globalThis.__bnScreen synchronously and fixes it for the root', async () => {
  const g = globalThis as Record<string, any>;
  g.__bnScreen = '/main';
  try {
    const mod = await import('./screen.js?native-host');
    assert.equal(mod.screen(), '/main');
    g.__bnScreen = '/login';
    assert.equal(mod.screen(), '/main');
  } finally {
    delete g.__bnScreen;
  }
});
