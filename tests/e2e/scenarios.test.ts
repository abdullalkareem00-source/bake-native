import assert from 'node:assert/strict';
import { list } from 'e2e/runner';
import { beforeEach, test, vi } from 'vitest';
import { load } from '../../examples/brownfield-catalog.ts';
import { SCENARIOS } from './scenarios.ts';

test('each Brownfield screen, including the embedded gallery, has one scenario with its own web build', () => {
  const expected = load()
    .rows.filter((row) => !row.e2e)
    .flatMap((row) => {
      const paths = [`${row.renderer}/${row.id}`];
      if (row.gallery) paths.push('gallery');
      return paths.map((screen) => [screen, row.category, `/${row.example}/dist/web/`]);
    });
  const actual = Object.values(SCENARIOS).map(({ screen, category, webPath }) => [screen, category, webPath]);
  assert.deepEqual(actual.sort(), expected.sort());
});

const mobile = {
  cwd: import.meta.dirname,
  config: 'e2e.scenarios.config.ts',
  targets: ['ios-cloud', 'android-cloud'],
  excludeTags: ['parity'],
};

beforeEach(() => {
  // list() only collects tests. Supply both targets without acquiring a device.
  vi.stubEnv('E2E_IOS_CLOUD_SESSIONS', 'list-ios');
  vi.stubEnv('E2E_ANDROID_CLOUD_SESSIONS', 'list-android');
  return () => {
    vi.unstubAllEnvs();
  };
});

test('the native run covers every catalog screen on both hosts without parity or agent steps', async () => {
  const { pairs } = await list(mobile);
  for (const target of mobile.targets) {
    const tests = pairs.filter((p) => p.target === target && p.disposition === 'run');
    for (const { file, title, tags } of tests) {
      assert.ok(!tags.includes('agent') && !file.startsWith('brownfield-parity/'), `${file} › ${title}`);
      const screens = Object.values(SCENARIOS).filter((s) => tags.includes(s.screen) && tags.includes(s.category));
      assert.equal(screens.length, 1, `${file} › ${title} needs one screen and its category`);
    }
    const covered = new Set(tests.flatMap((p) => p.tags));
    const missing = Object.values(SCENARIOS)
      .filter((s) => !covered.has(s.screen))
      .map((s) => s.screen);
    assert.deepEqual(missing, [], `${target} screens without a functional E2E: ${missing.join(', ')}`);
  }
});

test('accessibility includes roles, image labels and dialog focus across both renderers', async () => {
  const { pairs } = await list({ ...mobile, tags: ['a11y'] });
  for (const target of mobile.targets) {
    const tests = pairs.filter((p) => p.target === target && p.disposition === 'run');
    const tags = new Set(tests.flatMap((p) => p.tags));
    for (const renderer of ['react', 'octane']) {
      for (const screen of ['a11y-overlays', 'images', 'element-api']) {
        assert.ok(
          tags.has(`${renderer}/${screen}`),
          `${target} is missing accessibility coverage for ${renderer}/${screen}`,
        );
      }
    }
    assert.ok(tests.every((p) => p.tags.includes('a11y') && !p.tags.includes('parity')));
  }
});
