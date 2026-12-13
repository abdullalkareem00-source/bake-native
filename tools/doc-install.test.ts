import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { frameworkMarkdown, frameworks } from '../docs/src/lib/framework-markdown.ts';
import { packageCommand, packageManagers } from '../docs/src/lib/package-manager.ts';
import { installIssues } from './doc-install.ts';

const router = readFileSync(new URL('../docs/content/docs/guides/router.mdx', import.meta.url), 'utf8');
const launch = readFileSync(new URL('../docs/content/docs/guides/screens.mdx', import.meta.url), 'utf8');
const fence = (command: string, lang = 'npm') => ['```' + lang, command, '```'].join('\n');

test('router installation and entry point match the selected framework', () => {
  assert.deepEqual(installIssues(router), []);
  for (const framework of frameworks) {
    const selected = frameworkMarkdown(router, framework);
    const binding = '@bake-native/' + framework + '-router';
    for (const guide of [selected, frameworkMarkdown(launch, framework)]) {
      assert.ok(guide.includes("from '" + binding + "'"));
      assert.match(guide, /const appRouter = createRouter\(\[/);
      assert.ok(guide.includes('<RouterProvider router={appRouter} />'));
    }
    assert.ok(selected.includes('const focused = useIsFocused()'));
    assert.ok(selected.includes('useRouterState((state) => state.canGoBack)'));
    assert.ok(selected.includes('const router = useRouter()'));
    assert.ok(selected.includes('const router = useRouter<typeof appRouter>()'));
    assert.ok(selected.includes(framework === 'react' ? 'src/App.tsx' : 'src/App.tsrx'));
    assert.ok(selected.includes('npm install @bake-native/screens'));
    assert.doesNotMatch(selected, /<\/?FrameworkTabs?\b|@link:|@file:|@workspace:/);
    const installs = selected.split('\n').filter((line) => /^npm install .*?-router/.test(line));
    assert.deepEqual(installs, ['npm install ' + binding]);
    for (const manager of packageManagers) {
      assert.equal(
        packageCommand(installs[0]!, manager),
        manager + (manager === 'npm' ? ' install ' : ' add ') + binding,
      );
    }
    const other = frameworks.find((name) => name !== framework);
    assert.ok(!selected.includes('@bake-native/' + other + '-router'));
  }
});

test('public installs reject a checkout, mixed router bindings or a single-manager shell fence', () => {
  for (const source of ['link:../pkg', 'workspace:*', 'file:../pkg', 'portal:./pkg']) {
    assert.ok(installIssues(fence('npm install @bake-native/screens@' + source)).length);
  }
  assert.ok(installIssues(fence('pnpm add @bake-native/screens', 'sh')).length);
  assert.ok(installIssues(fence('npm install @bake-native/react-router @bake-native/octane-router')).length);
  assert.ok(
    installIssues(router.replace('install @bake-native/react-router', 'install @bake-native/octane-router')).length,
  );
  assert.deepEqual(installIssues(fence('npm install @bake-native/screens@0.0.1')), []);
});

test('framework selection keeps platform tabs and literal Markdown examples intact', () => {
  const sample = fence('<FrameworkTab value="React">', 'mdx');
  const text = ['<Tabs>', sample, '</Tabs>'].join('\n');
  assert.equal(frameworkMarkdown(text, 'octane'), text);
});
