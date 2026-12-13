// A copy of an example app whose app.hbc is padded to a given size with code that never runs:
// one function, assigned to a global and never called, whose body is distinct statements and
// strings. The first screen (App.tsrx, styles, the baked app.baked) is the same as the original
// app's, so launches of two padded copies differ only in app.hbc's size.
//
//   import { paddedApp } from './hbc-pad.ts';
//   paddedApp({ from: 'examples/app', to: '<dir>', statements: 20000 })
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** JS source of the pad: `statements` distinct statements in a function nobody calls. */
export function padSource(statements, { run = false } = {}) {
  const lines = ['globalThis.__bakeHbcPad = function bakeHbcPad(a) {'];
  for (let i = 0; i < statements; i++) {
    lines.push(
      `  a.push("pad ${i} ${((i * 2654435761) >>> 0).toString(36)} ${((i * 40503) >>> 0).toString(36)}" + a.length * ${i + 3});`,
    );
  }
  lines.push('  return a;', '};');
  // run: executed while the bundle loads (module init work that grows with the bundle).
  if (run) lines.push('globalThis.__bakeHbcPad([]);');
  lines.push('');
  return lines.join('\n');
}

/** Copies `from` (an example app: package.json + src/) to `to` with the pad imported first. */
export function paddedApp({ from, to, statements, run = false }) {
  from = resolve(from);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  cpSync(join(from, 'src'), join(to, 'src'), { recursive: true });
  cpSync(join(from, 'package.json'), join(to, 'package.json'));
  // The example's own packages, when it has them (else it resolves them from the workspace, as
  // the copy then does). A junction on Windows: a directory symlink needs a privilege there.
  if (existsSync(join(from, 'node_modules')))
    symlinkSync(join(from, 'node_modules'), join(to, 'node_modules'), 'junction');
  writeFileSync(join(to, 'src/__pad.js'), padSource(statements, { run }));
  const app = join(to, 'src/App.tsrx');
  writeFileSync(app, `import './__pad.js';\n${readFileSync(app, 'utf8')}`);
  return to;
}
