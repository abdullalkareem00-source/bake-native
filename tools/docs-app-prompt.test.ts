import assert from 'node:assert/strict';
import { test } from 'vitest';
import { appPrompt } from '../docs/src/lib/app-prompt.ts';

test('copying without an idea leaves the app choice to the user', () => {
  const prompt = appPrompt('', 'pnpm');
  assert.equal(appPrompt('   ', 'pnpm'), prompt);
  assert.match(prompt, /ask me what I want to build and wait for my answer/);
  assert.match(prompt, /https:\/\/bake-native\.com\/llms\.txt/);
  assert.match(prompt, /pnpm bake check --json/);
});

test('the user’s idea replaces the question and keeps its original wording', () => {
  const prompt = appPrompt('  여행 계획 앱 & $5 budget tracker  ', 'npm');
  assert.ok(prompt.startsWith('Build the following with BakeNative: 여행 계획 앱 & $5 budget tracker\n'));
  assert.doesNotMatch(prompt, /ask me what I want to build/);
  assert.match(prompt, /npx bake check --json/);
});

test('the prompt checks registry coverage before falling back to a custom API or view', () => {
  const prompt = appPrompt('a music player', 'pnpm');
  const commands = [...prompt.matchAll(/`(pnpm bake [^`]+)`/g)].map((match) => match[1]);
  assert.deepEqual(commands, [
    'pnpm bake add <name> --dry-run --json',
    'pnpm bake add <name>',
    'pnpm bake module new <Name>',
    'pnpm bake view new <Name>',
    'pnpm bake view gen <spec-path>',
    'pnpm bake check --json',
  ]);
});

test('new apps use the selected package manager and the public starter', () => {
  for (const manager of ['npm', 'pnpm', 'yarn', 'bun'] as const) {
    const prompt = appPrompt('', manager);
    assert.ok(prompt.includes(`${manager} create bake-app my-app`));
    assert.doesNotMatch(prompt, /unpublished|source-starter|early preview/i);
  }
});
