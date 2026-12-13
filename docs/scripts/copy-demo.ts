// Builds the full Octane gallery and the landing page's standalone counter.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const docsDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(docsDir, '..', 'examples', 'app');

// Run the pnpm that runs this script (npm_execpath): on Windows `pnpm` is a .cmd shim that
// execFileSync cannot start, and with corepack there may be no global pnpm at all.
const pnpm = process.env.npm_execpath;
const [cmd, prefix]: [string, string[]] = pnpm && /\.c?js$/.test(pnpm) ? [process.execPath, [pnpm]] : ['pnpm', []];
execFileSync(cmd, [...prefix, 'run', 'build:web'], {
  cwd: appDir,
  stdio: 'inherit',
});

execFileSync(cmd, [...prefix, 'exec', 'bake', 'build', '--root', 'landing-counter', '--target', 'web'], {
  cwd: appDir,
  stdio: 'inherit',
});

for (const [app, slug] of [
  [appDir, 'demo'],
  [join(appDir, 'landing-counter'), 'counter-octane'],
] as const) {
  const built = join(app, 'dist', 'web');
  const outDir = join(docsDir, 'public', slug);
  if (!existsSync(join(built, 'index.html'))) {
    throw new Error(`example app web build not found at ${built}`);
  }
  rmSync(outDir, { recursive: true, force: true });
  cpSync(built, outDir, { recursive: true });

  // Cloudflare serves /demo/index.html at /demo, where ./assets would resolve against the site root.
  const indexHtml = join(outDir, 'index.html');
  writeFileSync(indexHtml, readFileSync(indexHtml, 'utf8').replaceAll('"./assets/', `"/${slug}/assets/`));
  console.log(`copied ${built} -> ${outDir}`);
}
