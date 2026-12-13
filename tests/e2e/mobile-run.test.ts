import assert from 'node:assert/strict';
import { test } from 'vitest';
import { needsLocalDaemon } from './mobile-run.ts';

test('a local mobile run prepares the selected device before the SDK attaches', () => {
  assert.ok(needsLocalDaemon('android', true, ['run']));
  assert.ok(needsLocalDaemon('android-aar', true, ['run', '--target=web,android-aar']));
  assert.ok(needsLocalDaemon('ios', false, ['run', '-t', 'ios', '--device', 'sim']));
  assert.ok(needsLocalDaemon('ios', true, ['doctor', '--target', 'ios']));
  assert.ok(needsLocalDaemon('android', true, ['mcp']));
});

test('listing, unconfigured devices, and other targets leave the local daemon alone', () => {
  assert.equal(needsLocalDaemon('ios', true, ['list', '--target', 'ios']), false);
  assert.equal(needsLocalDaemon('android', false, ['run']), false);
  assert.equal(needsLocalDaemon('android', true, ['run', '--target', 'ios-cloud,android-cloud']), false);
  assert.equal(needsLocalDaemon('ios', true, ['run', '-t', 'web']), false);
});
