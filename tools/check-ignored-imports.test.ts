// node --test tools/check-ignored-imports.test.ts
// No tracked source imports a git-ignored file (tools/check-ignored-imports.ts): specifiers are
// found and resolved, an example importing an ignored vendor/ file fails, a tracked file under an
// ignored directory and non-ignored imports pass, and the repository's own sources pass.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'vitest';
import { fileURLToPath } from 'node:url';
import { check, relativeImports, resolveImport } from './check-ignored-imports.ts';

const script = fileURLToPath(new URL('./check-ignored-imports.ts', import.meta.url));

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'bake-ignored-'));
  for (const [rel, text] of Object.entries<any>(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  const git = (...args) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
  git('init', '-q');
  git('add', '-A');
  return { dir, git };
}

test('relative specifiers are found with their line', () => {
  const text = [
    "import a from './a';",
    "import { b,\n  c } from '../b.js';",
    "export * from './c';",
    "import './side.css';",
    "const d = await import('./d');",
    "const e = require('./e');",
    "const f = new URL('./f.wasm', import.meta.url);",
    "import pkg from 'pkg';",
    '@import "./g.css";',
    '.x { background: url(./h.png) }',
  ].join('\n');
  assert.deepEqual(
    relativeImports(text).map((x) => `${x.line}:${x.spec}`),
    ['1:./a', '3:../b.js', '4:./c', '5:./side.css', '6:./d', '7:./e', '8:./f.wasm', '10:./g.css', '11:./h.png'],
  );
});

test('specifiers resolve like the bundler (extensions, index, .js naming .ts)', () => {
  const { dir } = fixture({ 'src/a.tsrx': '', 'src/lib/index.ts': '', 'src/c.ts': '' });
  assert.equal(resolveImport(dir, 'src/main.ts', './a'), 'src/a.tsrx');
  assert.equal(resolveImport(dir, 'src/main.ts', './lib'), 'src/lib/index.ts');
  assert.equal(resolveImport(dir, 'src/main.ts', './c.js'), 'src/c.ts');
  assert.equal(resolveImport(dir, 'src/main.ts', './missing'), null);
});

test('an example importing an ignored vendor/ file fails; tracked and plain imports pass', () => {
  const { dir, git } = fixture({
    '.gitignore': 'vendor/\n',
    'examples/fake/src/main.ts':
      "import { layout } from './vendor/pretext';\nimport ok from './ok';\nimport kept from './kept/vendor/x';\n",
    'examples/fake/src/ok.ts': 'export default 1;\n',
    'examples/fake/src/vendor/pretext.ts': 'export const layout = 1;\n',
    'examples/fake/src/kept/vendor/x.ts': 'export default 2;\n',
  });
  git('add', '-f', 'examples/fake/src/kept/vendor/x.ts'); // tracked although ignored: fine
  assert.deepEqual(check(dir), [
    {
      file: 'examples/fake/src/main.ts',
      line: 1,
      spec: './vendor/pretext',
      target: 'examples/fake/src/vendor/pretext.ts',
    },
  ]);
  const r = spawnSync(process.execPath, [script, '--root', dir], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(
    r.stderr,
    /^examples\/fake\/src\/main\.ts:1: \.\/vendor\/pretext -> examples\/fake\/src\/vendor\/pretext\.ts \(ignored by git\)$/m,
  );
  assert.match(r.stderr, /missing from every clone/);
});

test('a directory import with no index file (a vendored package) is checked as the directory', () => {
  const { dir } = fixture({
    '.gitignore': 'vendor/\n',
    'examples/fake/src/main.js': "import pkg from './vendor/pkg';\n",
    'examples/fake/src/vendor/pkg/package.json': '{ "main": "lib/main.js" }\n',
    'examples/fake/src/vendor/pkg/lib/main.js': 'export default 1;\n',
  });
  assert.deepEqual(
    check(dir).map((v) => v.target),
    ['examples/fake/src/vendor/pkg'],
  );
});

test('package sources and renderer entry points cannot re-export ignored code', () => {
  const { dir } = fixture({
    '.gitignore': 'generated/\n',
    'packages/p/src/deep/index.ts': "export * from '../generated/table';\n",
    'packages/p/src/generated/table.ts': 'export const t = 1;\n',
    'packages/react/src/index.js': "export * from './generated/controls.js';\n",
    'packages/react/src/generated/controls.js': 'export const View = 1;\n',
    'packages/octane/src/ui/index.tsrx': "export * from './generated/List.tsrx';\n",
    'packages/octane/src/ui/generated/List.tsrx': 'export const List = 1;\n',
  });
  assert.deepEqual(
    check(dir).map(({ file }) => file),
    ['packages/octane/src/ui/index.tsrx', 'packages/p/src/deep/index.ts', 'packages/react/src/index.js'],
  );
});

test('the repository imports no ignored file', () => {
  const r = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});
