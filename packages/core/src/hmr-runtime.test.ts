// pnpm exec vitest run packages/core/src/hmr-runtime.test.ts
//
// hmr-runtime.js: the module registry of a `bake dev` native bundle. Each test runs the runtime in a
// VM context of its own (it is a classic script that installs globalThis.__bakeHmr) and defines
// modules as `bake dev` does: __bakeHmr.define(id, function (require, module, exports, hot, $RefreshReg$, $RefreshSig$) {…}).
// React Fast Refresh on a real renderer, with state kept, is in native-dev.test.ts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';
import { test } from 'vitest';

const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'hmr-runtime.js'), 'utf8');

type Factory = (
  require: (id: string) => any,
  module: { id: string; exports: any },
  exports: any,
  hot: any,
  reg: (type: unknown, id: string) => void,
  sig: () => (type: unknown) => unknown,
) => void;

/** A value of the runtime's context as one of this one (its arrays have that context's prototypes). */
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

function runtime() {
  const context = createContext({});
  runInContext(source, context, { filename: 'hmr-runtime.js' });
  const hmr = runInContext('__bakeHmr', context);
  return {
    hmr,
    define: (id: string, factory: Factory) => hmr.define(id, factory),
    level: () => runInContext('globalThis.__bakeHmrLastLevel', context),
  };
}

test('define and require: a module runs once, when first required, and requires by id', () => {
  const { hmr, define } = runtime();
  const ran: string[] = [];
  define('src/a.ts', (_require, _module, exports) => {
    ran.push('a');
    exports.value = 1;
  });
  define('~entry', (require, module) => {
    ran.push('entry');
    module.exports = { a: require('src/a.ts'), again: require('src/a.ts') };
  });
  assert.deepEqual(ran, [], 'a definition does not run the module');
  const entry = hmr.require('~entry');
  assert.deepEqual(ran, ['entry', 'a']);
  assert.equal(entry.a.value, 1);
  assert.equal(entry.a, entry.again, 'one evaluation');
  assert.equal(hmr.require('~entry'), entry);
  assert.deepEqual(plain(hmr.ids()).sort(), ['src/a.ts', '~entry']);
  assert.ok(hmr.has('src/a.ts') && !hmr.has('src/b.ts'));
  assert.throws(() => hmr.require('src/b.ts'), /"src\/b\.ts" is not in the bundle/);
  define('~bad', (require) => require('src/missing.ts'));
  assert.throws(() => hmr.require('~bad'), /"src\/missing\.ts" is not in the bundle \(required by ~bad\)/);
});

test('level 1: a module that accepts itself takes its update; dispose hands data to the next evaluation', () => {
  const { hmr, define, level } = runtime();
  const trace: string[] = [];
  const counter =
    (version: number): Factory =>
    (_require, _module, exports, hot) => {
      // What the last evaluation left (hot.data), as Octane's components keep their instances.
      const kept = hot.data.count ?? 0;
      trace.push(`run v${version} kept ${kept}`);
      exports.version = version;
      exports.count = kept;
      hot.dispose((data: any) => {
        trace.push(`dispose v${version}`);
        data.count = kept + 1;
      });
      hot.accept((next: any) => trace.push(`accept v${version} -> v${next.version}`));
    };
  let entryRuns = 0;
  define('src/counter.ts', counter(1));
  define('~entry', (require, module) => {
    entryRuns++;
    module.exports = require('src/counter.ts');
  });
  hmr.require('~entry');

  // A definition of a running module waits for the update.
  define('src/counter.ts', counter(2));
  assert.equal(hmr.require('src/counter.ts').version, 1);
  assert.equal(hmr.apply(['src/counter.ts'], ['~entry'], []), 1);
  assert.equal(level(), 1);
  assert.deepEqual(plain(hmr.last), { level: 1, modules: ['src/counter.ts'] });
  assert.deepEqual(trace, ['run v1 kept 0', 'dispose v1', 'run v2 kept 1', 'accept v1 -> v2']);
  assert.equal(entryRuns, 1, 'the importer did not run again');
  assert.equal(hmr.require('src/counter.ts').count, 1);

  define('src/counter.ts', counter(3));
  hmr.apply(['src/counter.ts'], ['~entry'], []);
  assert.deepEqual(trace.slice(4), ['dispose v2', 'run v3 kept 2', 'accept v2 -> v3']);
});

test('level 1: an importer that accepts a dependency is called with the new module', () => {
  const { hmr, define } = runtime();
  const got: any[] = [];
  let parentRuns = 0;
  define('src/dep.ts', (_r, _m, exports) => {
    exports.value = 'a';
  });
  define('src/other.ts', (_r, _m, exports) => {
    exports.value = 'x';
  });
  define('src/parent.ts', (require, _m, exports, hot) => {
    parentRuns++;
    exports.dep = require('src/dep.ts');
    require('src/other.ts');
    // A path relative to the module, without its extension, and a list of them.
    hot.accept('./dep', (next: any) => got.push(['one', next?.value]));
    hot.accept(['./dep.ts', './other'], (mods: any[]) => got.push(['list', mods.map((m) => m?.value)]));
  });
  define('~entry', (require) => require('src/parent.ts'));
  hmr.require('~entry');

  define('src/dep.ts', (_r, _m, exports) => {
    exports.value = 'b';
  });
  assert.equal(hmr.apply(['src/dep.ts'], ['~entry'], []), 1);
  assert.deepEqual(got, [
    ['one', 'b'],
    ['list', ['b', undefined]],
  ]);
  assert.equal(parentRuns, 1);
});

test('level 2: an update nobody accepts goes up to the entry, which runs again', () => {
  const { hmr, define, level } = runtime();
  const runs: string[] = [];
  const leaf =
    (value: string): Factory =>
    (_r, _m, exports) => {
      runs.push('leaf');
      exports.value = value;
    };
  define('src/leaf.ts', leaf('a'));
  define('src/untouched.ts', (_r, _m, exports) => {
    runs.push('untouched');
    exports.ok = true;
  });
  define('src/mid.ts', (require, _m, exports) => {
    runs.push('mid');
    exports.value = require('src/leaf.ts').value + '!';
  });
  let mounted = '';
  define('~entry', (require) => {
    runs.push('entry');
    require('src/untouched.ts');
    mounted = require('src/mid.ts').value;
  });
  hmr.require('~entry');
  assert.equal(mounted, 'a!');
  runs.length = 0;

  define('src/leaf.ts', leaf('b'));
  assert.equal(hmr.apply(['src/leaf.ts'], ['~entry'], []), 2);
  assert.equal(level(), 2);
  assert.equal(mounted, 'b!', 'the entry mounted the new tree');
  assert.deepEqual(runs, ['leaf', 'mid', 'entry'], 'each module on the way once, the others not at all');
  assert.deepEqual(plain(hmr.last.modules).sort(), ['src/leaf.ts', 'src/mid.ts', '~entry']);
});

test('a factory that throws rolls the update back, and the next one applies', () => {
  const { hmr, define, level } = runtime();
  const disposed: string[] = [];
  define('src/a.ts', (_r, _m, exports, hot) => {
    exports.value = 'a1';
    hot.data.seen = 'a1';
    hot.accept();
    hot.dispose((data: any) => {
      disposed.push('a1');
      data.seen = 'disposed';
    });
  });
  define('src/b.ts', (_r, _m, exports, hot) => {
    exports.value = 'b1';
    hot.accept();
  });
  define('~entry', (require, module) => {
    module.exports = { a: require('src/a.ts'), b: require('src/b.ts') };
  });
  const entry = hmr.require('~entry');

  define('src/a.ts', (_r, _m, exports, hot) => {
    exports.value = 'a2';
    hot.accept();
  });
  define('src/b.ts', () => {
    throw new Error('b2 is broken');
  });
  assert.throws(() => hmr.apply(['src/a.ts', 'src/b.ts'], ['~entry'], []), /b2 is broken/);
  assert.equal(level(), undefined, 'no update was applied');
  // Both modules are what they were, a.ts too, though its new factory ran first.
  assert.equal(hmr.require('src/a.ts'), entry.a);
  assert.equal(hmr.require('src/a.ts').value, 'a1');
  assert.equal(hmr.require('src/b.ts').value, 'b1');

  // The fix: the same modules defined again apply on the rolled back registry.
  define('src/a.ts', (_r, _m, exports, hot) => {
    exports.value = 'a3';
    exports.seen = hot.data.seen;
    hot.accept();
  });
  define('src/b.ts', (_r, _m, exports, hot) => {
    exports.value = 'b3';
    hot.accept();
  });
  assert.equal(hmr.apply(['src/a.ts', 'src/b.ts'], ['~entry'], []), 1);
  assert.equal(hmr.require('src/a.ts').value, 'a3');
  assert.equal(hmr.require('src/b.ts').value, 'b3');
});

test('invalidate: the importers take the update, and at the entry it asks for a reload (level 3)', () => {
  const { hmr, define } = runtime();
  const runs: string[] = [];
  const child =
    (version: number, invalidate: boolean): Factory =>
    (_r, _m, exports, hot) => {
      runs.push(`child v${version}`);
      exports.version = version;
      hot.accept((next: any) => {
        // As Octane's components do when an update changes more than they can swap in place.
        if (invalidate) hot.invalidate(`v${next.version} changed its exports`);
      });
    };
  define('src/child.ts', child(1, true));
  let parentAccepts = true;
  define('src/parent.ts', (require, _m, exports, hot) => {
    runs.push('parent');
    exports.child = require('src/child.ts').version;
    if (parentAccepts) hot.accept();
  });
  define('~entry', (require) => {
    runs.push('entry');
    require('src/parent.ts');
  });
  hmr.require('~entry');
  runs.length = 0;

  // The child gives the update up: its parent runs again, and accepts it.
  define('src/child.ts', child(2, true));
  assert.equal(hmr.apply(['src/child.ts'], ['~entry'], []), 1);
  assert.deepEqual(runs, ['child v2', 'parent']);
  assert.equal(hmr.require('src/parent.ts').child, 2);

  // An entry that invalidates has nobody above it: only a reload can take the update, and the
  // registry stays as it was.
  define('~entry', (require, _m, _e, hot) => {
    require('src/parent.ts');
    hot.accept(() => hot.invalidate('the root changed'));
  });
  hmr.apply(['~entry'], ['~entry'], []);
  define('~entry', (require, _m, _e, hot) => {
    require('src/parent.ts');
    hot.accept();
  });
  assert.throws(
    () => hmr.apply(['~entry'], ['~entry'], []),
    /^Error: __BAKE_HMR_RELOAD__: ~entry invalidated \(the root changed\)/,
  );
  // Outside an update nothing can take an invalidation.
  define('src/late.ts', (_r, _m, _e, hot) => hot.invalidate('at load'));
  assert.throws(() => hmr.require('src/late.ts'), /__BAKE_HMR_RELOAD__: src\/late\.ts invalidated: at load/);
});

test('prune: a module the update removed is told, once nothing requires it', () => {
  const { hmr, define } = runtime();
  const pruned: string[] = [];
  define('src/gone.ts', (_r, _m, exports, hot) => {
    exports.value = 'gone';
    hot.data.key = 'k';
    hot.prune((data: any) => pruned.push(`gone ${data.key}`));
  });
  define('src/app.ts', (require, _m, exports, hot) => {
    exports.value = require('src/gone.ts').value;
    hot.accept();
  });
  define('~entry', (require) => require('src/app.ts'));
  hmr.require('~entry');

  define('src/app.ts', (_require, _m, exports, hot) => {
    exports.value = 'alone';
    hot.accept();
  });
  assert.equal(hmr.apply(['src/app.ts'], ['~entry'], ['src/gone.ts']), 1);
  assert.deepEqual(pruned, ['gone k']);
  assert.equal(hmr.has('src/gone.ts'), false);
  assert.throws(() => hmr.require('src/gone.ts'), /not in the bundle/);
});

/** A refresh runtime that records its calls (refresh-runtime.js: the names hmr-runtime.js uses). */
function fakeRefresh(boundary: (id: string, prev: any, next: any) => string | undefined) {
  const calls: string[] = [];
  return {
    calls,
    runtime: {
      injectIntoGlobalHook: () => calls.push('inject'),
      register: (_type: unknown, id: string) => calls.push(`register ${id}`),
      createSignatureFunctionForTransform: () => (type: unknown) => type,
      registerExportsForReactRefresh: (id: string) => calls.push(`exports ${id}`),
      validateRefreshBoundaryAndEnqueueUpdate(id: string, prev: any, next: any) {
        const message = boundary(id, prev, next);
        calls.push(`validate ${id} ${message ?? 'ok'}`);
        return message;
      },
      performReactRefresh: () => calls.push('refresh'),
    },
  };
}

test('React Fast Refresh: a module of components is a boundary, refreshed once the update is in', () => {
  const { hmr, define, level } = runtime();
  // As refresh-runtime.js: a boundary when every export is a component (here: a function).
  const refresh = fakeRefresh((_id, _prev, next) =>
    Object.values(next).every((v) => typeof v === 'function') ? undefined : 'export is not a component',
  );
  hmr.refresh(refresh.runtime);
  assert.deepEqual(refresh.calls, ['inject'], 'the hook is in place before any module runs');

  const component =
    (label: string): Factory =>
    (_r, _m, exports, _hot, reg, sig) => {
      const s = sig();
      const App = () => label;
      s(App);
      exports.App = App;
      reg(App, 'App');
    };
  let entryRuns = 0;
  define('~vendor/react.js', (_r, _m, exports) => {
    exports.createElement = () => null;
  });
  define('src/App.tsx', component('v1'));
  define('~entry', (require) => {
    entryRuns++;
    require('~vendor/react.js');
    require('src/App.tsx');
  });
  hmr.require('~entry');
  // The app's module registered its component under its id; a module outside the app is left alone.
  assert.deepEqual(refresh.calls.slice(1), ['register src/App.tsx App', 'exports src/App.tsx']);

  refresh.calls.length = 0;
  define('src/App.tsx', component('v2'));
  assert.equal(hmr.apply(['src/App.tsx'], ['~entry'], []), 1);
  assert.equal(level(), 1);
  assert.deepEqual(refresh.calls, [
    'register src/App.tsx App',
    'exports src/App.tsx',
    'validate src/App.tsx ok',
    // In the update itself, not on the refresh runtime's timer.
    'refresh',
  ]);
  assert.equal(entryRuns, 1, 'the boundary took the update');
});

test('React Fast Refresh: a module that is no boundary hands the update to its importers', () => {
  const { hmr, define } = runtime();
  const refresh = fakeRefresh((_id, _prev, next) =>
    Object.values(next).every((v) => typeof v === 'function') ? undefined : 'export is not a component',
  );
  hmr.refresh(refresh.runtime);
  const runs: string[] = [];
  const constants =
    (title: string): Factory =>
    (_r, _m, exports) => {
      runs.push('constants');
      exports.title = title;
    };
  define('src/constants.ts', constants('one'));
  define('src/App.tsx', (require, _m, exports, _hot, reg) => {
    runs.push('App');
    const { title } = require('src/constants.ts');
    exports.App = () => title;
    reg(exports.App, 'App');
  });
  let entryRuns = 0;
  define('~entry', (require) => {
    entryRuns++;
    require('src/App.tsx');
  });
  hmr.require('~entry');
  runs.length = 0;
  refresh.calls.length = 0;

  // constants.ts exports no component: App.tsx, which imports it, runs again and is the boundary.
  define('src/constants.ts', constants('two'));
  assert.equal(hmr.apply(['src/constants.ts'], ['~entry'], []), 1);
  assert.deepEqual(runs, ['constants', 'App']);
  assert.deepEqual(
    refresh.calls.filter((c) => c.startsWith('validate') || c === 'refresh'),
    ['validate src/constants.ts export is not a component', 'validate src/App.tsx ok', 'refresh'],
  );
  assert.equal(hmr.require('src/App.tsx').App(), 'two');
  assert.equal(entryRuns, 1);

  // A component module that gains an export which is no component is no boundary either: with
  // nothing between it and the entry, the entry mounts again (level 2).
  define('src/App.tsx', (require, _m, exports, _hot, reg) => {
    const { title } = require('src/constants.ts');
    exports.App = () => title;
    exports.version = 2;
    reg(exports.App, 'App');
  });
  assert.equal(hmr.apply(['src/App.tsx'], ['~entry'], []), 2);
  assert.equal(entryRuns, 2);
});

test('Octane: a component module hands its components over in hot.data, or gives the update up', () => {
  const { hmr, define, level } = runtime();
  const swaps: string[] = [];
  // The shape of Octane's compiled HMR code: components live in hot.data, an update swaps their
  // implementation in place, and a module whose exports changed invalidates.
  const component =
    (version: number, names: string[]): Factory =>
    (_r, _m, exports, hot) => {
      const components = (hot.data.__octaneUniversalComponents ??= {});
      for (const name of names) {
        const impl = () => `${name} v${version}`;
        if (components[name]) {
          swaps.push(`${name} -> v${version}`);
          components[name].impl = impl;
        } else {
          components[name] = { impl };
        }
        exports[name] = components[name];
      }
      hot.accept((next: any) => {
        if (Object.keys(next).join() !== names.join()) hot.invalidate('exports changed');
      });
    };
  let entryRuns = 0;
  let mounted: any;
  define('src/App.tsrx', component(1, ['App']));
  define('~entry', (require) => {
    entryRuns++;
    mounted = require('src/App.tsrx').App;
  });
  hmr.require('~entry');
  const instance = mounted;
  assert.equal(instance.impl(), 'App v1');

  // The same component object, with the new implementation: what is mounted keeps its state.
  define('src/App.tsrx', component(2, ['App']));
  assert.equal(hmr.apply(['src/App.tsrx'], ['~entry'], []), 1);
  assert.deepEqual(swaps, ['App -> v2']);
  assert.equal(hmr.require('src/App.tsrx').App, instance, 'the component the tree holds');
  assert.equal(instance.impl(), 'App v2');
  assert.equal(entryRuns, 1);

  // An update that changes the module's exports cannot be swapped in place: the entry mounts again.
  define('src/App.tsrx', component(3, ['App', 'Extra']));
  assert.equal(hmr.apply(['src/App.tsrx'], ['~entry'], []), 2);
  assert.equal(level(), 2);
  assert.equal(entryRuns, 2);
  assert.equal(mounted.impl(), 'App v3');
});
