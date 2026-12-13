#!/usr/bin/env node
// Per-family probe: builds one app per @octanejs/shadcn family, imported from npm as shipped
// (rendering every exported component of the family), with `bake build --target <targets>`, and
// groups the errors by cause (fail-closed rule id, link error, Octane universal compiler).
// A build stops at the first failing stage, so a family shows its first blocker only. Writes probe-report.json next to this file.
//   node tools/probe.ts [--base radix|react-aria|base-ui] [--targets ios,android,windows] [--only a,b] [--jobs N]
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const app = resolve(here, '..');
const repo = resolve(app, '../..');
const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const base = opt('--base', 'radix');
const targets = opt('--targets', 'ios,android,windows');
const only = opt('--only', '')?.split(',').filter(Boolean);
const jobs = Number(opt('--jobs', 4));

const pkgDir = realpathSync(join(app, 'node_modules/@octanejs/shadcn'));
const uiDir = join(pkgDir, 'src/bases', base, 'ui');
const subpath = (f) =>
  `@octanejs/shadcn/${base === 'radix' ? '' : `${base}/`}${f.replace(/(^|-)([a-z])/g, (_, __, c) => c.toUpperCase())}`;
const families = readdirSync(uiDir)
  .filter((f) => f.endsWith('.tsrx'))
  .map((f) => f.slice(0, -5))
  .filter((f) => !only.length || only.includes(f))
  .sort();

const work = join(app, '.probes', base);
rmSync(work, { recursive: true, force: true });

function probeApp(family) {
  const src = readFileSync(join(uiDir, `${family}.tsrx`), 'utf8');
  const names = [...src.matchAll(/^export (?:function|const) ([A-Z]\w*)/gm)]
    .map((m) => m[1])
    .filter((n) => !/Variants$|Context$|Provider$/.test(n) || n.endsWith('Provider'));
  const dir = join(work, family);
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: `probe-${family}`, private: true, type: 'module' }));
  writeFileSync(
    join(dir, 'src/App.tsrx'),
    [
      `import { ${names.join(', ')} } from '${subpath(family)}';`,
      '',
      'export function App() @{',
      '  <div>',
      ...names.map((n) => `    <${n} />`),
      '  </div>',
      '}',
      '',
    ].join('\n'),
  );
  return { dir, names };
}

// The cause of a diagnostic: the fail-closed rule id, the missing export of a link error, or the
// Octane universal compiler's message.
function cause(line) {
  let m = line.match(/\(([a-z][a-z0-9-]+)\)\.?\s*$/);
  if (m) return m[1];
  m = line.match(/\[MISSING_EXPORT\] "(\w+)" is not exported/);
  if (m) return `missing-export:${m[1]}`;
  m = line.match(/Octane universal compiler: (.*?)(?: at \S+)?$/);
  if (m)
    return `universal-compiler:${m[1].replace(/runtime import "(\w+)" has no universal renderer implementation\.?/, 'no universal $1').replace(/universal renderer modules require named imports from octane\.?/, 'namespace import of octane')}`;
  return null;
}

const run = (family) =>
  new Promise<any>((done) => {
    const { dir, names } = probeApp(family);
    const child = spawn(
      process.execPath,
      [
        join(repo, 'packages/cli/dist/bake.js'),
        'build',
        '--root',
        dir,
        '--out',
        join(dir, 'dist'),
        '--target',
        targets,
      ],
      { cwd: app, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', () => {
      const res: Record<string, any> = { family, components: names, targets: {} };
      let cur = null;
      for (const line of out.split('\n')) {
        const head = line.match(/^([✓✗])\s+(\w+)\s/);
        if (head) {
          cur = res.targets[head[2]] = { ok: head[1] === '✓', causes: {}, sample: {} };
          continue;
        }
        if (!cur || !/error/.test(line)) continue;
        const c = cause(line) ?? 'other';
        cur.causes[c] = (cur.causes[c] ?? 0) + 1;
        cur.sample[c] ??= line
          .trim()
          .replace(/\S*node_modules\/(?:\.pnpm\/\S*?\/node_modules\/)?@octanejs\//g, '@octanejs/')
          .slice(0, 300);
      }
      if (!Object.keys(res.targets).length) res.error = out.slice(-1500);
      done(res);
    });
  });

const queue = [...families];
const results = [];
await Promise.all(
  Array.from({ length: jobs }, async () => {
    while (queue.length) {
      const f = queue.shift();
      const r = await run(f);
      results.push(r);
      const s = Object.entries<any>(r.targets)
        .map(([t, v]) => `${t}:${v.ok ? 'ok' : Object.keys(v.causes).join('+')}`)
        .join(' ');
      console.log(`${f.padEnd(16)} ${s}${r.error ? ' (no report)' : ''}`);
    }
  }),
);
results.sort((a, b) => a.family.localeCompare(b.family));
writeFileSync(join(here, `probe-report.${base}.json`), JSON.stringify(results, null, 2) + '\n');
