#!/usr/bin/env node
// The repository's own apps keep their registry modules (bake add) as the registry ships them, so
// a fix to a module reaches every copy, and a build that copies an app's modules (examples'
// build scripts) never puts an old one back:
//   - each app has the current registry version, or the exact pinned negative fixture version,
//     and its native/<name>/
//     files are the ones its lock names (a hand edit shows here, as bake diff would show it);
//   - a copy a build script wrote and the repository keeps (examples/*/AppModules/.../App/) is
//     the registry's file.
// Fix: `bake upgrade --root <app> <module>` (the registry in registry/r), then rebuild the example.
//
//   node tools/check-module-copies.ts
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));

// Negative fixtures keep their platform-specific contracts as the registry evolves.
const PINNED = new Map([
  ['tests/fail-closed/apps/module-haptics haptics', '2.0.0'], // Missing Windows implementation.
  ['tests/fail-closed/apps/module-linking linking', '2.0.1'], // Missing Android implementation.
  ['tests/bake-config/apps/linking linking', '2.0.1'], // iOS-only copy for per-target diagnostics.
]);

/** Copies a build writes from an app's native/<name>/ and the repository keeps. */
const GENERATED_COPY = /^examples\/[^/]+\/AppModules\/Sources\/BakeNativeAppModules\/App\/([^/]+)\/([^/]+)$/;

const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

/**
 * Problems in `root` (a repository checkout): [{ path, problem }]. `files`: the tracked files
 * (defaults to `git ls-files`).
 */
export function check(root = repo, files = trackedFiles(root)) {
  const problems = [];
  const registryDir = join(root, 'registry/modules');
  const versions = new Map();
  if (existsSync(registryDir)) {
    for (const name of readdirSync(registryDir)) {
      const manifest = join(registryDir, name, 'module.json');
      if (existsSync(manifest)) versions.set(name, JSON.parse(readFileSync(manifest, 'utf8')).version);
    }
  }
  for (const lockPath of files.filter((f) => basename(f) === 'bake-modules.json')) {
    if (!existsSync(join(root, lockPath))) continue;
    const app = dirname(lockPath);
    const lock = JSON.parse(readFileSync(join(root, lockPath), 'utf8'));
    for (const [name, entry] of Object.entries<any>(lock.modules ?? {})) {
      if (entry.registry !== 'bakenative' || !versions.has(name)) continue;
      if (entry.version !== versions.get(name) && entry.version !== PINNED.get(`${app} ${name}`)) {
        problems.push({
          path: lockPath,
          problem: `${name} ${entry.version}, the registry has ${versions.get(name)}: bake module upgrade --root ${app} ${name}`,
        });
      }
      for (const [file, hash] of Object.entries(entry.files ?? {})) {
        const copy = `${app}/native/${name}/${file}`;
        if (!existsSync(join(root, copy)))
          problems.push({ path: copy, problem: 'missing (bake-modules.json names it)' });
        else if (sha256(join(root, copy)) !== hash)
          problems.push({
            path: copy,
            problem: `edited: not the ${name} ${entry.version} file its lock names (bake module diff)`,
          });
      }
    }
  }
  for (const path of files) {
    const m = GENERATED_COPY.exec(path);
    if (!m) continue;
    const source = join(registryDir, m[1], m[2]);
    if (!existsSync(source) || !existsSync(join(root, path))) continue;
    if (sha256(join(root, path)) !== sha256(source)) {
      problems.push({
        path,
        problem: `not registry/modules/${m[1]}/${m[2]}: the app it is copied from is behind, or the copy was edited by hand`,
      });
    }
  }
  return problems;
}

function trackedFiles(root) {
  return execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 })
    .split('\0')
    .filter(Boolean);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = check();
  for (const p of problems) console.error(`${p.path}: ${p.problem}`);
  if (problems.length) {
    console.error(
      `\ncheck-module-copies: ${problems.length} module ${problems.length === 1 ? 'copy differs' : 'copies differ'} from the registry`,
    );
    process.exit(1);
  }
  console.log("check-module-copies: every app module copy is the registry's");
}
