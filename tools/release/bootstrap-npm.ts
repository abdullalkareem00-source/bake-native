#!/usr/bin/env node
// One-time setup of the npm packages before the first release, run by a maintainer:
//   node tools/release/bootstrap-npm.ts            # prints the plan, changes nothing
//   node tools/release/bootstrap-npm.ts --apply    # publishes placeholders, adds trusted publishers
// npm trusted publishing can only be configured for a package that already exists, and the
// release workflow (.github/workflows/release.yml) publishes only through it. So for every public
// workspace package not yet on the registry, --apply publishes a placeholder 0.0.0 (a README and
// package.json, nothing else) and adds the trusted publisher the workflow needs
// (repository gronxb/bake-native, workflow release.yml, no environment, `npm stage publish`).
// A package that already has a trusted publisher is left alone. npm asks for the account's
// second factor on each write; run it in a terminal. --deprecate also deprecates the placeholders
// (npm asks for the second factor on every deprecation; publish and trust can skip it for 5 minutes).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { workspaceDirs } from '../check-deps.ts';

const REPOSITORY = 'gronxb/bake-native';
const WORKFLOW = 'release.yml';
const PLACEHOLDER = '0.0.0';

const { values } = parseArgs({
  options: { apply: { type: 'boolean', default: false }, deprecate: { type: 'boolean', default: false } },
});

function npm(args, { inherit = false } = {}) {
  const r = spawnSync('npm', args, {
    encoding: 'utf8',
    stdio: inherit ? 'inherit' : 'pipe',
    shell: process.platform === 'win32',
  });
  return { ok: r.status === 0, out: (r.stdout ?? '').trim(), err: (r.stderr ?? '').trim() };
}

function must(args) {
  const r = npm(args, { inherit: true });
  if (!r.ok) {
    console.error(`bootstrap-npm: npm ${args.join(' ')} failed`);
    process.exit(1);
  }
}

const packages = workspaceDirs()
  .map((dir) => join(dir, 'package.json'))
  .filter(existsSync)
  .map((file) => JSON.parse(readFileSync(file, 'utf8')))
  .filter((pkg) => !pkg.private && (pkg.name?.startsWith('@bake-native/') || ['bake-native', 'create-bake-app'].includes(pkg.name)))
  .sort((a, b) => a.name.localeCompare(b.name));

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

// A write right after a publish can 404 until the registry catches up: retry for up to fifteen minutes.
function retry(args) {
  for (let i = 0; ; i++) {
    const r = npm(args, { inherit: true });
    if (r.ok) return;
    if (i === 90) {
      console.error(`bootstrap-npm: npm ${args.join(' ')} failed`);
      process.exit(1);
    }
    console.log(`bootstrap-npm: retrying in 10 s (the registry may not show a new package yet)`);
    sleep(10_000);
  }
}

const plan = packages.map((pkg) => {
  const exists = npm(['view', `${pkg.name}@${PLACEHOLDER}`, 'version']).ok || npm(['view', pkg.name, 'name']).ok;
  const placeholder = npm(['view', `${pkg.name}@${PLACEHOLDER}`, 'deprecated']);
  const deprecated = placeholder.ok && placeholder.out !== '';
  const trust = exists ? npm(['trust', 'list', pkg.name, '--json']) : null;
  const trusted = !!trust?.ok && trust.out.includes(REPOSITORY) && trust.out.includes(WORKFLOW);
  return { pkg, exists, deprecated, hasPlaceholder: placeholder.ok, trusted };
});

for (const { pkg, exists, deprecated, hasPlaceholder, trusted } of plan) {
  const steps = [
    !exists && `publish ${PLACEHOLDER} placeholder`,
    values.deprecate && (!exists || (hasPlaceholder && !deprecated)) && `deprecate ${PLACEHOLDER}`,
    !trusted && `trust ${REPOSITORY} ${WORKFLOW}`,
  ].filter(Boolean);
  console.log(`${pkg.name}: ${steps.length ? steps.join(', then ') : 'ready'}`);
}
if (!values.apply) {
  console.log(`\nNothing changed. Run with --apply to do the steps above.`);
  process.exit(0);
}

const whoami = npm(['whoami']);
if (!whoami.ok) {
  console.error('bootstrap-npm: log in first (npm login)');
  process.exit(1);
}

// Publish every missing placeholder first, so the registry has caught up by the later writes.
for (const { pkg, exists } of plan) {
  if (exists) continue;
  const dir = mkdtempSync(join(tmpdir(), 'bake-npm-bootstrap-'));
  try {
    writeFileSync(
      join(dir, 'package.json'),
      JSON.stringify(
        {
          name: pkg.name,
          version: PLACEHOLDER,
          description: `Placeholder for ${pkg.name}. Releases start at 0.1.0.`,
          license: pkg.license,
          repository: pkg.repository,
        },
        null,
        2,
      ) + '\n',
    );
    writeFileSync(
      join(dir, 'README.md'),
      `# ${pkg.name}\n\nThis version is a placeholder that reserves the name. Install a release instead: https://bake-native.com/docs/installation\n`,
    );
    must(['publish', dir, '--access', 'public']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
for (const { pkg, exists, deprecated, hasPlaceholder } of plan) {
  if (!values.deprecate || (exists && (!hasPlaceholder || deprecated))) continue;
  retry(['deprecate', `${pkg.name}@${PLACEHOLDER}`, 'Placeholder. Install a release from 0.1.0 on.']);
}
for (const { pkg, trusted } of plan) {
  if (!trusted)
    retry([
      'trust',
      'github',
      pkg.name,
      '--repository',
      REPOSITORY,
      '--file',
      WORKFLOW,
      '--allow-stage-publish',
      '--yes',
    ]);
}
console.log('\nEvery package exists and trusts the release workflow.');
