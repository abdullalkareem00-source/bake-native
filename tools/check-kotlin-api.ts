#!/usr/bin/env node
// Kotlin source inventory for the Signal Engine Android host (com.bakenative).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const android = join(root, 'native/android');
const inventory = join(android, 'kotlin-public-api.txt');
const studio =
  process.platform === 'darwin'
    ? '/Applications/Android Studio.app/Contents'
    : process.platform === 'win32' && process.env.ProgramFiles
      ? join(process.env.ProgramFiles, 'Android', 'Android Studio')
      : '/opt/android-studio';
const compiler = process.platform === 'win32' ? 'kotlinc.bat' : 'kotlinc';
const compilerHomes = [
  process.env.KOTLIN_HOME,
  ...[
    process.env.KOTLINC,
    ...(process.env.PATH ?? '')
      .split(delimiter)
      .filter(Boolean)
      .map((dir) => join(dir, compiler)),
  ]
    .filter((path) => path && existsSync(path))
    .map((path) => dirname(dirname(realpathSync(path)))),
  join(studio, 'plugins', 'Kotlin', 'kotlinc'),
];
const kotlin = compilerHomes.find((home) => home && existsSync(join(home, 'lib', 'kotlin-compiler.jar')));
if (!kotlin) {
  if (process.argv.includes('--if-available')) {
    console.log('Kotlin public API check skipped: no Kotlin compiler distribution (set KOTLIN_HOME).');
    process.exit(0);
  }
  console.error('Kotlin compiler distribution required. Set KOTLIN_HOME or install Kotlin with Android Studio.');
  process.exit(1);
}

const javaHome =
  process.env.JAVA_HOME ||
  (kotlin.startsWith(studio) && join(studio, 'jbr', ...(process.platform === 'darwin' ? ['Contents', 'Home'] : [])));
const java = javaHome ? join(javaHome, 'bin', process.platform === 'win32' ? 'java.exe' : 'java') : 'java';
const roots = [join(android, 'bakenative/src/main/kotlin/com/bakenative')];
const result = spawnSync(
  java,
  ['-cp', join(kotlin, 'lib', '*'), join(root, 'tools/kotlin-api/Inventory.java'), ...roots],
  { encoding: 'utf8' },
);
if (result.error || result.status !== 0) {
  console.error(result.error ?? result.stderr);
  process.exit(1);
}

const header =
  '# Public Kotlin declarations in the Signal Engine Android host (com.bakenative).\n# Review changes before updating with node tools/check-kotlin-api.ts --write.\n';
const actual = header + result.stdout.replaceAll('\r\n', '\n');
if (process.argv[2] === '--write') {
  writeFileSync(inventory, actual);
} else {
  const expected = readFileSync(inventory, 'utf8').replaceAll('\r\n', '\n');
  if (actual !== expected) {
    const oldLines = new Set(expected.trimEnd().split('\n'));
    const newLines = new Set(actual.trimEnd().split('\n'));
    for (const line of oldLines) if (!newLines.has(line)) console.error(`- ${line}`);
    for (const line of newLines) if (!oldLines.has(line)) console.error(`+ ${line}`);
    console.error('Kotlin public API differs from native/android/kotlin-public-api.txt');
    process.exit(1);
  }
  console.log('Kotlin public API matches native/android/kotlin-public-api.txt');
}
