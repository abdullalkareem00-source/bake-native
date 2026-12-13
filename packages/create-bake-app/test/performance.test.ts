import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';

const base = new URL('../templates/base/', import.meta.url);
const source = (path: string) => readFileSync(new URL(path, base), 'utf8');

test('the standalone monitor is installed only in debug hosts', () => {
  for (const file of ['BakePerfWindow', 'PerfOverlay', 'PerfPanel', 'PerfSamples']) {
    assert.match(source(`ios/App/Performance/${file}.swift`), /^#if DEBUG\n[\s\S]*\n#endif\n$/);
  }
  const app = source('ios/App/App.swift');
  assert.match(app, /#if DEBUG\s+let window = BakePerfWindow\(windowScene: scene\)\s+window.shakeMenu = true/);
  assert.doesNotMatch(app.replace(/#if DEBUG[\s\S]*?#endif/g, ''), /BakePerfWindow|shakeMenu/);
  assert.match(source('android/app/src/debug/AndroidManifest.xml'), /com\.bakenative\.debug\.DebugApplication/);
  assert.doesNotMatch(source('android/app/src/main/AndroidManifest.xml'), /DebugApplication/);
});

if (process.platform === 'darwin') {
  test('display samples count missed refreshes, reset each window and bound the footprint history', () => {
    const input =
      source('ios/App/Performance/PerfSamples.swift') +
      `
var samples = PerfSamples()
for i in 0...50 where i != 49 {
  _ = samples.record(at: Double(i) / 100, period: 0.01)
}
precondition(samples.frames.last!.fps == 98 && samples.frames.last!.missed == 1 && abs(samples.frames.last!.peak - 20) < 0.001)
for i in 51...100 { _ = samples.record(at: Double(i) / 100, period: 0.01) }
precondition(samples.frames.last!.fps == 100 && samples.frames.last!.missed == 0)
precondition(abs(samples.frames.last!.p95 - 10) < 0.001)
let root = NSObject()
samples.append(memoryMiB: 3, time: 0)
samples.append(memoryMiB: 12.5, time: 1)
samples.observe(root: ObjectIdentifier(root), label: "orders", now: 2)
samples.append(memoryMiB: 9, time: 3)
precondition(samples.delta == -3.5)
for i in 0..<35 { samples.append(memoryMiB: Double(i), time: Double(i) + 4) }
precondition(samples.delta == 21.5)
samples.observe(root: ObjectIdentifier(root), label: "orders", now: 17)
precondition(samples.marks.count == 1 && axisPosition(samples.marks[0].time, now: 17) == 0.5)
samples.observe(root: nil, label: "", now: 32.1)
precondition(samples.marks.map { $0.label } == ["Close · orders"])
precondition(samples.delta == 31)
precondition(samples.memory == (5..<35).map { Double($0) })
`;
    const run = spawnSync('swift', ['-D', 'DEBUG', '-'], { input, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
  }, 60_000);
}
