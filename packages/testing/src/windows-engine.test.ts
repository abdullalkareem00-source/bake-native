// node --test packages/testing/src/windows-engine.test.ts
// The Windows engine server's pure parts: UIA nodes as SemanticNodes, option checks, and the
// manifest the client declares (describeEngine of the same engine the server serves).
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { describeEngine } from '@e2e-dev/core/engine';
import { resolveExpression } from './index.ts';
import { toSemantic } from './index.ts';
import { keyMessage, linkArgs, listen, bakeWindowsHost, uiaToSemantic } from './windows-engine.ts';

const uia = {
  type: 'Window',
  name: 'BakeNative',
  rect: { x: -8, y: -31, width: 916, height: 859 },
  children: [
    { type: 'TitleBar', name: '', children: [{ type: 'Button', name: 'Close' }] },
    {
      type: 'Pane',
      name: '',
      children: [
        {
          type: 'Group',
          name: 'Demos',
          aria: 'navigation',
          children: [
            { type: 'Button', name: 'Starter', aria: 'button', patterns: ['Invoke', 'Toggle'], toggle: 1 },
            { type: 'Button', name: 'Transit', aria: 'button', patterns: ['Invoke', 'Toggle'], toggle: 0 },
          ],
        },
        {
          type: 'Button',
          name: 'Count: 0',
          aria: 'button',
          rect: { x: 411, y: 201, width: 78, height: 29 },
          patterns: ['Invoke'],
        },
        { type: 'Group', name: '', aria: 'paragraph', children: [{ type: 'Text', name: 'Hello', aria: 'text' }] },
        { type: 'CheckBox', name: 'Remember me', id: 'remember', toggle: 1, disabled: true },
        { type: 'Edit', name: 'Email', id: 'email', value: 'a@b.c', offscreen: true },
        {
          type: 'Slider',
          name: 'Rating',
          aria: 'slider',
          patterns: ['RangeValue'],
          range: { value: 4, min: 1, max: 5, step: 1 },
          focused: true,
        },
        { type: 'Text', name: 'Accessibility', aria: 'heading', level: 2, help: 'h', live: 'polite', landmark: 80000 },
      ],
    },
  ],
};

test('UIA nodes as SemanticNodes', () => {
  const root = uiaToSemantic(uia, '3');
  assert.deepEqual(root.ref, { id: 'u', revision: '3' });
  assert.equal(root.role, undefined);
  assert.equal(root.children.length, 1, 'the TitleBar is left out');
  const pane = root.children[0];
  assert.equal(pane.ref.id, 'u.1', 'refs keep the UIA child index');
  const [nav, count, para, check, edit, slider, heading] = pane.children;
  assert.equal(nav.role, 'navigation');
  assert.deepEqual(nav.children[0].states, { pressed: true }, 'a toggle button is pressed');
  assert.equal(nav.children[1].states, undefined);
  assert.deepEqual(count, {
    ref: { id: 'u.1.1', revision: '3' },
    role: 'button',
    name: 'Count: 0',
    rect: { x: 411, y: 201, width: 78, height: 29 },
    attributes: { controlType: 'Button', ariaRole: 'button', patterns: 'Invoke' },
  });
  assert.equal(para.role, 'group');
  assert.deepEqual(para.children[0], {
    ref: { id: 'u.1.2.0', revision: '3' },
    role: 'text',
    name: 'Hello',
    text: 'Hello',
    attributes: { controlType: 'Text', ariaRole: 'text' },
  });
  assert.equal(slider.value, '4', 'RangeValue as the value');
  assert.deepEqual(slider.states, { focused: true });
  assert.equal(slider.attributes.rangeMax, '5');
  assert.equal(heading.role, 'heading');
  assert.equal(heading.level, 2);
  assert.deepEqual(
    [heading.attributes.helpText, heading.attributes.live, heading.attributes.landmark],
    ['h', 'polite', '80000'],
  );
  assert.deepEqual(check.states, { disabled: true, checked: true });
  assert.equal(check.testId, 'remember');
  assert.deepEqual(edit.states, { hidden: true });
  assert.equal(edit.value, 'a@b.c');
});

test('locators resolve over the UIA tree', () => {
  const root = uiaToSemantic(uia, '1');
  const text = (value) => ({ kind: 'text', value, exact: true });
  const byRole = resolveExpression(
    { kind: 'query', query: { kind: 'role', value: text('button'), name: text('Count: 0') } },
    root,
  );
  assert.deepEqual(
    byRole.map((n) => n.ref.id),
    ['u.1.1'],
  );
  assert.deepEqual(
    resolveExpression({ kind: 'query', query: { kind: 'text', value: text('Hello') } }, root).map((n) => n.ref.id),
    ['u.1.2.0'],
  );
  assert.deepEqual(
    resolveExpression({ kind: 'query', query: { kind: 'testId', value: text('remember') } }, root).map((n) => n.ref.id),
    ['u.1.3'],
  );
  assert.equal(
    resolveExpression({ kind: 'query', query: { kind: 'role', value: text('button'), name: text('Close') } }, root)
      .length,
    0,
  );
});

test('options fail closed', () => {
  assert.throws(() => bakeWindowsHost(undefined), /options are required/);
  assert.throws(() => bakeWindowsHost({ exe: 'a.exe', tree: 'dom' }), /tree must be one of/);
  assert.throws(() => bakeWindowsHost({ exe: 'a.exe', input: 'sendinput' }), /input must be one of/);
  assert.throws(() => bakeWindowsHost({ exe: 'a.exe', tree: 'core', input: 'uia' }), /needs tree 'uia'/);
  assert.throws(() => bakeWindowsHost({ exe: 'a.exe', launch: 'later' }), /launch must be one of/);
  assert.throws(() => bakeWindowsHost({ exe: 'a.exe', ready: { file: '' } }), /ready must be/);
});

test('links become arguments, keys become window messages', () => {
  assert.deepEqual(linkArgs('bake-parity5://cell?bundle=C%3A%5Cb&size=390x844&external-capture'), [
    '--bundle',
    'C:\\b',
    '--size',
    '390x844',
    '--external-capture',
  ]);
  assert.deepEqual(keyMessage('Escape'), { vk: 0x1b });
  assert.deepEqual(keyMessage('Enter'), { vk: 0x0d, char: String.fromCharCode(13) });
  assert.deepEqual(keyMessage('r'), { vk: 0x52, char: 'r' });
  assert.deepEqual(keyMessage('/'), { vk: 0, char: '/' });
  assert.throws(() => keyMessage('Shift+Tab'), /modifier/);
});

test('core rects become screen rects: less the page and container scroll, fixed views stay', () => {
  const tree = {
    role: 'root',
    scroll: { x: 0, y: 300 },
    children: [
      {
        ref: 'e1',
        role: 'generic',
        rect: { x: 0, y: 0, width: 400, height: 2000 },
        children: [
          { ref: 'e2', role: 'button', rect: { x: 10, y: 900, width: 80, height: 30 } },
          {
            ref: 'e3',
            role: 'generic',
            rect: { x: 0, y: 1000, width: 400, height: 200 },
            scroll: { x: 0, y: 50 },
            children: [{ ref: 'e4', role: 'button', rect: { x: 0, y: 1100, width: 80, height: 30 } }],
          },
          { ref: 'e5', role: 'generic', fixed: true, rect: { x: 0, y: 760, width: 400, height: 40 } },
        ],
      },
    ],
  };
  const root = toSemantic(tree, '1');
  const [body] = root.children;
  assert.equal(body.rect.y, -300);
  assert.equal(body.children[0].rect.y, 600, 'the page scrolled 300');
  assert.equal(body.children[1].rect.y, 700, 'the container itself moves with the page only');
  assert.equal(body.children[1].children[0].rect.y, 750, 'inside it: page 300 + container 50');
  assert.equal(body.children[2].rect.y, 760, 'position: fixed does not move');
});

test('the manifest lists screenshots, observe, locate and perform', () => {
  const m = describeEngine(bakeWindowsHost({ exe: 'a.exe', tree: 'uia' }));
  assert.equal(m.platform, 'windows');
  for (const method of [
    'engine/observe',
    'engine/locate',
    'engine/perform',
    'artifacts/screenshot',
    'session/restart',
    'lifecycle/doctor',
    'keyboard/type',
    'keyboard/press',
  ] as const) {
    assert.ok(m.methods.includes(method), `${method} in ${m.methods.join(', ')}`);
  }
  assert.ok(!m.methods.includes('session/openLink'), 'no links unless launch: link');
  const linked = describeEngine(bakeWindowsHost({ exe: 'a.exe', launch: 'link', ready: 'window' }));
  assert.ok(linked.methods.includes('session/openLink'), linked.methods.join(', '));
});

test('the socket listener binds loopback only', () => {
  assert.throws(() => listen(4320, { host: '0.0.0.0' }), /loopback only/);
  assert.throws(() => listen(4320, { host: '192.168.0.10' }), /loopback only/);
});
