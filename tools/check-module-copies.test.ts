// node --test tools/check-module-copies.test.ts
// The repository's apps keep their registry modules as the registry ships them
// (tools/check-module-copies.ts): an app behind the registry, an edited copy and a stale copy a
// build script wrote each fail; current copies pass; and the repository passes.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'vitest';
import { check } from './check-module-copies.ts';

const sha = (text) => createHash('sha256').update(text).digest('hex');

const NEW = 'public final class ShareModule { /* 1.2.1: settles once */ }\n';
const OLD = 'public final class ShareModule {}\n';

function lock(version, text) {
  return JSON.stringify({
    format: 1,
    modules: { share: { registry: 'bakenative', module: 'Share', version, files: { 'Share.ios.swift': sha(text) } } },
  });
}

/** A checkout: the registry's share at 1.2.1, plus `files`. Returns { root, files }. */
function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), 'bake-module-copies-'));
  const all = {
    'registry/modules/share/module.json': JSON.stringify({ name: 'share', version: '1.2.1' }),
    'registry/modules/share/Share.ios.swift': NEW,
    ...files,
  };
  for (const [rel, text] of Object.entries<any>(all)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), text);
  }
  return { root, files: Object.keys(all) };
}

test('an app on the registry version with its locked files passes', () => {
  const { root, files } = fixture({
    'tests/app/bake-modules.json': lock('1.2.1', NEW),
    'tests/app/native/share/Share.ios.swift': NEW,
  });
  assert.deepEqual(check(root, files), []);
});

test('an app behind the registry fails, naming the upgrade', () => {
  const { root, files } = fixture({
    'tests/app/bake-modules.json': lock('1.2.0', OLD),
    'tests/app/native/share/Share.ios.swift': OLD,
  });
  const problems = check(root, files);
  assert.equal(problems.length, 1);
  assert.match(
    problems[0].problem,
    /share 1\.2\.0, the registry has 1\.2\.1: bake module upgrade --root tests\/app share/,
  );
});

test('a copy edited after bake add fails', () => {
  const { root, files } = fixture({
    'tests/app/bake-modules.json': lock('1.2.1', NEW),
    'tests/app/native/share/Share.ios.swift': `${NEW}// edited\n`,
  });
  assert.deepEqual(
    check(root, files).map((p) => p.path),
    ['tests/app/native/share/Share.ios.swift'],
  );
});

test('a negative fixture keeps only its explicitly pinned version', () => {
  const lockFile = 'tests/fail-closed/apps/module-linking/bake-modules.json';
  for (const [version, errors] of [
    ['2.0.1', 0],
    ['2.0.0', 1],
  ] as [string, number][]) {
    const { root, files } = fixture({
      [lockFile]: JSON.stringify({ format: 1, modules: { linking: { registry: 'bakenative', version, files: {} } } }),
      'registry/modules/linking/module.json': JSON.stringify({ name: 'linking', version: '2.1.0' }),
    });
    assert.equal(check(root, files).length, errors, version);
  }
});

test('a copy a build script wrote that is not the registry file fails', () => {
  const copy = 'examples/ios-brownfield/AppModules/Sources/BakeNativeAppModules/App/share/Share.ios.swift';
  assert.deepEqual((check as any)(...Object.values(fixture({ [copy]: NEW }))), []);
  assert.deepEqual(
    (check as any)(...Object.values(fixture({ [copy]: OLD }))).map((p) => p.path),
    [copy],
  );
});

test('the repository passes', () => {
  assert.deepEqual(check(), []);
});
