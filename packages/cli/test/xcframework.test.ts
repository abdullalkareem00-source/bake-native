import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { onTestFinished, test } from 'vitest';
import { buildFramework } from '../src/xcframework.ts';

test(
  'an iOS framework built from an npm release candidate has numeric bundle versions',
  {
    skip: process.platform !== 'darwin',
  },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bake-framework-version-'));
    onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
    const swift = join(dir, 'Probe.swift');
    writeFileSync(swift, 'public func probe() {}\n');
    const { resources } = await buildFramework({
      module: 'Probe',
      slice: 'ios',
      swift: [swift],
      bundleId: 'com.bakenative.probe',
      version: '0.1.0-rc.1',
      work: join(dir, 'work'),
      out: join(dir, 'out'),
    });
    const info = JSON.parse(
      execFileSync('plutil', ['-convert', 'json', '-o', '-', join(resources, 'Info.plist')], { encoding: 'utf8' }),
    );
    assert.equal(info.CFBundleShortVersionString, '0.1.0');
    assert.equal(info.CFBundleVersion, '1.1.0');
  },
);
