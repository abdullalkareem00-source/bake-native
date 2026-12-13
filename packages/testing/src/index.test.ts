// node --test packages/testing/src/index.test.ts
// @bake-native/testing: the fixture argument checks (fail closed, same on both targets),
// the url globs, and the Windows engine's tree → SemanticNode conversion and locator resolution.
import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  globRegExp,
  bakeMac,
  bakeWeb,
  bakeWindows,
  resolveExpression,
  routeQuery,
  toSemantic,
  untilCondition,
} from './index.ts';

test('until conditions', () => {
  assert.deepEqual(untilCondition({ text: 'a' }), { text: 'a' });
  assert.deepEqual(untilCondition({ noText: 'a' }), { no_text: 'a' });
  assert.deepEqual(untilCondition('idle'), { idle: true });
  assert.deepEqual(untilCondition('netIdle'), { net_idle: true });
  for (const bad of [undefined, 'soon', { text: 1 }, { text: 'a', noText: 'b' }, ['idle']])
    assert.throws(() => untilCondition(bad), /clock.until: expected/);
});

test('route queries', () => {
  assert.deepEqual(routeQuery('*/a', { fulfill: { json: { x: 1 } } }, { method: 'post', delayMs: 5, times: 2 }), {
    query: 'net',
    op: 'route',
    match: { url: '*/a', method: 'POST' },
    fulfill: { json: { x: 1 } },
    delay_ms: 5,
    times: 2,
  });
  assert.deepEqual(routeQuery('*', 'abort'), { query: 'net', op: 'route', match: { url: '*' }, abort: true });
  assert.deepEqual(routeQuery('*', { abort: 'timedout' }), {
    query: 'net',
    op: 'route',
    match: { url: '*' },
    abort: 'timedout',
  });
  assert.deepEqual(routeQuery('*', 'continue'), { query: 'net', op: 'route', match: { url: '*' }, continue: true });
  assert.throws(() => routeQuery('', 'abort'), /url must be a glob/);
  assert.throws(() => routeQuery('*', 'drop'), /action must be/);
  assert.throws(() => routeQuery('*', { fulfill: { json: 1, body: 'x' } }), /json or body/);
});

test('globs match like the core (`*` crosses `/`)', () => {
  const re = globRegExp('https://api.example.com/*');
  assert.ok(re.test('https://api.example.com/items?x=1'));
  assert.ok(!re.test('https://api.example.org/items'));
  assert.ok(globRegExp('*/greeting').test('https://api.example.com/greeting'));
  assert.ok(!globRegExp('*/greeting').test('https://api.example.com/greeting/2'));
  assert.ok(globRegExp('a.b(c)').test('a.b(c)'));
});

const tree = {
  ref: 'root',
  role: 'root',
  children: [
    {
      ref: 'e1',
      id: 1,
      role: 'generic',
      rect: { x: 0, y: 0, width: 900, height: 200 },
      children: [
        { ref: 'e2', id: 2, role: 'heading', level: 1, name: 'Inspect', text: 'Inspect' },
        { ref: 'e3', id: 3, role: 'text', text: 'Ticks: 3', testId: 'ticks' },
        { ref: 'e4', id: 4, role: 'button', name: 'Load greeting', text: 'Load greeting', testId: 'load' },
        { ref: 'e5', id: 5, role: 'button', name: 'Hidden', text: 'Hidden', style: { display: 'none' } },
        { ref: 'e6', id: 6, role: 'textbox', name: 'Task', value: 'milk', states: { disabled: true, focusable: true } },
      ],
    },
  ],
};
const root = toSemantic(tree, '1');
const ids = (expr) => resolveExpression(expr, root).map((n) => n.ref.id);
const str = (value, exact = false) => ({ kind: 'string', value, exact });

test('tree → SemanticNode', () => {
  assert.equal(root.ref.id, 'root');
  const [main] = root.children;
  assert.equal(main.role, undefined, 'generic boxes have no role');
  assert.deepEqual(main.rect, { x: 0, y: 0, width: 900, height: 200 });
  const [h1, ticks, load, hidden, field] = main.children;
  assert.deepEqual(h1, {
    ref: { id: 'e2', revision: '1' },
    role: 'heading',
    name: 'Inspect',
    text: 'Inspect',
    level: 1,
  });
  assert.equal(ticks.testId, 'ticks');
  assert.equal(load.role, 'button');
  assert.deepEqual(hidden.states, { hidden: true });
  assert.deepEqual(field.states, { disabled: true }, 'only the states e2e knows');
  assert.equal(field.value, 'milk');
});

test('locators resolve like the web engine would', () => {
  assert.deepEqual(ids({ kind: 'query', query: { kind: 'testId', value: str('ticks', true) } }), ['e3']);
  assert.deepEqual(
    ids({ kind: 'query', query: { kind: 'role', value: str('button', true), name: str('Load greeting', true) } }),
    ['e4'],
  );
  assert.deepEqual(
    ids({ kind: 'query', query: { kind: 'role', value: str('button', true) } }),
    ['e4'],
    'a role query skips hidden nodes',
  );
  assert.deepEqual(ids({ kind: 'query', query: { kind: 'role', value: str('heading', true), level: 2 } }), []);
  assert.deepEqual(
    ids({ kind: 'query', query: { kind: 'text', value: str('ticks:') } }),
    ['e3'],
    'text: substring, any case',
  );
  assert.deepEqual(
    ids({ kind: 'query', query: { kind: 'text', value: { kind: 'regexp', source: '^Ticks: \\d$', flags: '' } } }),
    ['e3'],
  );
  assert.deepEqual(ids({ kind: 'query', query: { kind: 'label', value: str('Task', true) } }), ['e6']);
  assert.deepEqual(ids({ kind: 'query', query: { kind: 'displayValue', value: str('milk', true) } }), ['e6']);
  assert.deepEqual(
    ids({ kind: 'query', query: { kind: 'role', value: str('textbox', true), states: { disabled: true } } }),
    ['e6'],
  );
  const buttons = { kind: 'query', query: { kind: 'role', value: str('button', true) } };
  assert.deepEqual(ids({ kind: 'query', query: { kind: 'text', value: str('i') } }), ['e2', 'e3', 'e4', 'e5']);
  assert.deepEqual(
    ids({ kind: 'index', source: { kind: 'query', query: { kind: 'text', value: str('i') } }, index: 'last' }),
    ['e5'],
  );
  assert.deepEqual(ids({ kind: 'query', query: { kind: 'text', value: str('i') }, scope: undefined }).length, 4);
  assert.deepEqual(ids({ kind: 'filter', source: buttons, hasText: str('greeting') }), ['e4']);
  assert.deepEqual(
    ids({
      kind: 'union',
      left: { kind: 'query', query: { kind: 'testId', value: str('load', true) } },
      right: { kind: 'query', query: { kind: 'testId', value: str('ticks', true) } },
    }),
    ['e3', 'e4'],
    'document order',
  );
  assert.throws(
    () => resolveExpression({ kind: 'selector', selector: '#x' }, root),
    /selector locators are not supported/,
  );
});

test('engines refuse missing setup', () => {
  assert.throws(() => bakeWindows({}), /the path of a debug BakeNative exe is required/);
  assert.throws(() => bakeWeb(undefined), /pass the web factory/);
  const engine = bakeWindows({ exe: 'C:/nowhere/app.exe' });
  assert.equal(engine.platform, 'windows');
  assert.deepEqual([...engine.capabilities].sort(), [
    'actions',
    'clock',
    'errors',
    'launch',
    'location',
    'net',
    'observation',
    'perf',
  ]);
});

test('bakeMac input: the core by default; the host tap point actions with input host', async () => {
  assert.throws(() => bakeMac({ exe: '/nowhere/Host', input: 'cgevent' }), /input must be 'core' or 'host'/);
  assert.equal(bakeMac({ exe: '/nowhere/Host' }).capabilities.has('pointer'), false);
  const host = bakeMac({ exe: '/nowhere/Host', input: 'host' });
  assert.equal(host.capabilities.has('pointer'), true);
  // Not launched: a tap reaches the inspect transport only once the app runs.
  await assert.rejects(host.perform({ id: 'e7', revision: '1' }, { kind: 'tap' }, {} as any), /the app is not running/);
  await assert.rejects(host.perform({ id: 'u.1.2', revision: '1' }, { kind: 'tap' }, {} as any), /is not a view/);
});

test('windowsApp act: view refs (eN) reach the app, other refs are not actionable', async () => {
  const { windowsApp } = await import('./index.ts');
  const app = windowsApp({ exe: 'C:/nowhere/app.exe' });
  await assert.rejects(app.act({ id: 'u.1.2', revision: '1' }, { kind: 'tap' }), /is not a view/);
  await assert.rejects(app.act({ id: 'e13', revision: '1' }, { kind: 'tap' }), /the app is not running/);
});
