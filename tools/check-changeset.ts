#!/usr/bin/env node
// A change to what a published package ships carries a changeset:
//   node tools/check-changeset.ts [--base <ref>]   (pnpm check runs it with the merge base)
// Published packages are the workspace packages without "private": true. What they ship: their
// package.json and the paths their "files" list names; when "files" has dist/ (a bundle built from
// the package's own modules) or there is no "files", every file but tests, CHANGELOG.md and build
// config. Any .changeset/*.md in the change satisfies it (an added one, or the release commit that
// consumes them). For a change users cannot see, add an empty one: `pnpm changeset --empty`.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { workspaceDirs } from './check-deps.ts';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const NOT_SHIPPED = /(^|\/)(CHANGELOG\.md|[^/]*\.test\.[cm]?[jt]sx?|tests?\/.*|__tests__\/.*|node_modules\/.*)$/;
const BUILD_CONFIG = /^(tsdown\.config\.[cm]?[jt]s|tsconfig(\.[\w-]+)?\.json|vitest\.config\.[cm]?[jt]s)$/;
const CHANGESET = /^\.changeset\/(?!README\.md$)[^/]+\.md$/;
const slash = (p) => p.split('\\').join('/');

/** The published packages: [{ dir (repo-relative, forward slashes), files }]. */
export function publishedPackages(root = repo) {
  return workspaceDirs(root).flatMap((dir) => {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    return pkg.private === true ? [] : [{ dir: slash(relative(root, dir)), files: pkg.files ?? null }];
  });
}

/** Whether `rel` (relative to the package) is part of what the package ships. */
export function shipped(rel, files) {
  if (NOT_SHIPPED.test(rel)) return false;
  if (rel === 'package.json') return true;
  const under = (entry) => rel === entry || rel.startsWith(entry.replace(/\/$/, '') + '/');
  if (files?.some((f) => f.startsWith('!') && under(f.slice(1)))) return false;
  if (files?.some((f) => !f.startsWith('!') && under(f))) return true;
  return (!files || files.includes('dist')) && !BUILD_CONFIG.test(rel);
}

/** The changed paths that need a changeset; [] when none do or the change has one. */
export function missingChangeset(paths, packages) {
  const p = paths.map(slash);
  if (p.some((x) => CHANGESET.test(x))) return [];
  return p.filter((x) =>
    packages.some(({ dir, files }) => x.startsWith(dir + '/') && shipped(x.slice(dir.length + 1), files)),
  );
}

function changedSince(base, root = repo) {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const mb = git('merge-base', 'HEAD', base);
  const tracked = git('diff', '--name-only', '--no-renames', mb).split('\n');
  const untracked = git('ls-files', '--others', '--exclude-standard').split('\n');
  return [...new Set([...tracked, ...untracked].filter(Boolean))];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--base');
  const base = i > 0 ? process.argv[i + 1] : 'origin/main';
  const missing = missingChangeset(changedSince(base), publishedPackages());
  if (missing.length) {
    console.error(
      `These shipped files of published packages changed without a changeset:\n${missing.map((x) => `  ${x}`).join('\n')}\n`,
    );
    console.error(
      'Run `pnpm changeset` and describe the change for users (no issue-tracker ids). If users see no ' +
        'change, run `pnpm changeset --empty`.',
    );
    process.exit(1);
  }
  console.log('changeset: ok');
}
