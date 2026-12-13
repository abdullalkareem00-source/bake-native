#!/usr/bin/env node
/**
 * Reproducible Boot Shell & Lazy Chunk (.hbc) Benchmark Harness.
 *
 * Builds realistic Octane & React multi-module apps with BakeNative's real
 * Rolldown + hermesc + `.baked` pipeline and executes them in cold OS processes
 * on real Hermes (`bake_headless`), measuring:
 *   - Boot `app.hbc` size vs `chunks/*.hbc` size
 *   - Frame 0 `.baked` commit time (`bakedCommitMs`)
 *   - Hermes VM init (`hermesInitMs`)
 *   - Boot bundle eval (`evalBundleMs`)
 *   - Dead-zone (`jsReadyMs` = VM init + boot eval + adopt commit)
 *   - On-demand first-tap interaction (`interactionMs`, verifying UI actually updates)
 *
 * Usage:
 *   node benchmarks/lazy-chunks-bench.ts [--runs 15] [--save baseline.json] [--compare baseline.json]
 */

import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type BenchmarkTrace,
  buildTraceFromHeadlessRun,
  deriveResumabilityTrialFromTrace,
  extractTraceSummary,
  pickMedianTrace,
  type TraceSummary,
  traceSlug,
  writeTraceFile,
} from './trace.ts';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const headlessBin = join(repo, 'native/rust/target/release/bake_headless');
const bakeCli = join(repo, 'packages/cli/dist/bake.js');
const latestJsonPath = join(repo, 'benchmarks/results/latest.json');
const tracesDirPath = join(repo, 'benchmarks/results/traces');

function getCommitSha(): string | undefined {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: repo,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return undefined;
  }
}

interface ArmResult {
  id: string;
  suite: 'heavy-feature' | 'multi-screen-20';
  renderer: 'octane' | 'react';
  mode: 'eager' | 'lazy' | 'resumable' | 'resumable-idle' | 'resumable-qrl';
  bootHbcBytes: number;
  lazyChunkCount: number;
  lazyChunksBytes: number;
  loadedChunksBytes: number;
  idleWakeMs?: number;
  otaDeltaBytes?: number;
  bakedLoaded: boolean;
  viewsCreatedOnAdopt: number;
  tapHandled: boolean;
  verifiedPostTap: boolean;
  chunksLoadedOnBoot: number;
  chunksLoadedAfterTap: number;
  runs: number;
  median: {
    bakedCommitMs: number;
    hermesInitMs: number;
    evalBundleMs: number;
    postCommitMs: number;
    jsReadyMs: number;
    interactionMs: number;
    secondTapMs?: number;
  };
  p95: {
    evalBundleMs: number;
    jsReadyMs: number;
    interactionMs: number;
  };
  traceSummary?: TraceSummary;
}

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
  return Number(sorted[idx].toFixed(3));
}

function makeHeavyCatalogSource(count: number, seedOffset: number, exportName: string): string {
  // Deterministic heavy data + inverted token index built on module evaluation,
  // modeling real-world storefront search index / analytics / formatting modules.
  const words = [
    'ceramic',
    'linen',
    'oak',
    'stoneware',
    'merino',
    'canvas',
    'walnut',
    'brass',
    'copper',
    'leather',
    'bamboo',
    'cotton',
    'wool',
    'steel',
    'glass',
    'felt',
  ];
  const staticRows: string[] = [];
  // Embed substantial static dictionary payload so bytecode size is realistic too.
  for (let i = 0; i < 600; i++) {
    const w1 = words[(i + seedOffset) % words.length];
    const w2 = words[(i * 3 + seedOffset) % words.length];
    staticRows.push(
      `["sku-${seedOffset}-${i}","${w1} ${w2} edition ${i}","Studio ${i % 19}","Crafted ${w1} piece #${i} designed for daily use with durable ${w2} finish",${24 + (i % 180)}]`,
    );
  }
  return `
const SEED_ROWS = [${staticRows.join(',')}];
function buildIndex() {
  let seed = ${7741 + seedOffset};
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const items = [];
  const index = Object.create(null);
  for (let i = 0; i < ${count}; i++) {
    const base = SEED_ROWS[i % SEED_ROWS.length];
    const title = base[1] + ' #' + i;
    const price = Math.round(base[4] * (0.8 + rnd() * 0.6));
    const item = { id: 'p' + i, title, maker: base[2], price };
    items.push(item);
    const toks = title.toLowerCase().split(' ');
    for (let j = 0; j < toks.length; j++) {
      const t = toks[j];
      if (!index[t]) index[t] = [];
      index[t].push(i);
    }
  }
  return { items, index };
}
const BUILT = buildIndex();
export function ${exportName}(query) {
  const q = String(query || 'ceramic').toLowerCase();
  const hits = BUILT.index[q] || [];
  return { total: BUILT.items.length, matches: hits.length, top: hits.length ? BUILT.items[hits[0]].title : 'none' };
}
`;
}

function makeOctaneAppFiles(mode: 'eager' | 'lazy'): Record<string, string> {
  const heavySearch = makeHeavyCatalogSource(6000, 1, 'searchCatalog');
  const heavyOrders = makeHeavyCatalogSource(4000, 17, 'searchOrders');
  const heavySettings = makeHeavyCatalogSource(4000, 31, 'searchSettings');

  const appSource =
    mode === 'eager'
      ? `import { useState } from 'octane';
import { searchCatalog } from './heavy-search.js';
import { searchOrders } from './heavy-orders.js';
import { searchSettings } from './heavy-settings.js';

export function App() @{
  const [count, setCount] = useState(0);
  const [status, setStatus] = useState('Ready');
  const onInc = () => setCount(count + 1);
  const onOpenSearch = () => {
    const r = searchCatalog('ceramic');
    setStatus('Found ' + r.matches + ' of ' + r.total);
  };
  const onOpenOrders = () => {
    const r = searchOrders('linen');
    setStatus('Orders ' + r.matches);
  };
  const onOpenSettings = () => {
    const r = searchSettings('oak');
    setStatus('Settings ' + r.matches);
  };
  <div style={{ padding: 16 }}>
    <p>Storefront Home</p>
    <p data-testid="counter">{'Count: ' + count}</p>
    <p data-testid="status">{status}</p>
    <button data-testid="inc" onClick={onInc}>Increment</button>
    <button data-testid="open-search" onClick={onOpenSearch}>Open Search</button>
    <button data-testid="open-orders" onClick={onOpenOrders}>Open Orders</button>
    <button data-testid="open-settings" onClick={onOpenSettings}>Open Settings</button>
  </div>
}
`
      : `import { useState } from 'octane';

export function App() @{
  const [count, setCount] = useState(0);
  const [status, setStatus] = useState('Ready');
  const onInc = () => setCount(count + 1);
  const onOpenSearch = () => {
    import('./heavy-search.js').then((m) => {
      const r = m.searchCatalog('ceramic');
      setStatus('Found ' + r.matches + ' of ' + r.total);
    });
  };
  const onOpenOrders = () => {
    import('./heavy-orders.js').then((m) => {
      const r = m.searchOrders('linen');
      setStatus('Orders ' + r.matches);
    });
  };
  const onOpenSettings = () => {
    import('./heavy-settings.js').then((m) => {
      const r = m.searchSettings('oak');
      setStatus('Settings ' + r.matches);
    });
  };
  <div style={{ padding: 16 }}>
    <p>Storefront Home</p>
    <p data-testid="counter">{'Count: ' + count}</p>
    <p data-testid="status">{status}</p>
    <button data-testid="inc" onClick={onInc}>Increment</button>
    <button data-testid="open-search" onClick={onOpenSearch}>Open Search</button>
    <button data-testid="open-orders" onClick={onOpenOrders}>Open Orders</button>
    <button data-testid="open-settings" onClick={onOpenSettings}>Open Settings</button>
  </div>
}
`;

  return {
    'package.json': JSON.stringify({
      name: `bench-octane-${mode}`,
      type: 'module',
      dependencies: { '@bake-native/octane': 'workspace:*', octane: '*' },
    }),
    'src/App.tsrx': appSource,
    'src/heavy-search.js': heavySearch,
    'src/heavy-orders.js': heavyOrders,
    'src/heavy-settings.js': heavySettings,
  };
}

function makeReactAppFiles(mode: 'eager' | 'lazy'): Record<string, string> {
  const heavySearch = makeHeavyCatalogSource(6000, 1, 'searchCatalog');
  const heavyOrders = makeHeavyCatalogSource(4000, 17, 'searchOrders');
  const heavySettings = makeHeavyCatalogSource(4000, 31, 'searchSettings');

  const appSource =
    mode === 'eager'
      ? `import { useState } from 'react';
import { searchCatalog } from './heavy-search.js';
import { searchOrders } from './heavy-orders.js';
import { searchSettings } from './heavy-settings.js';

export function App() {
  const [count, setCount] = useState(0);
  const [status, setStatus] = useState('Ready');
  return (
    <div style={{ padding: 16 }}>
      <p>Storefront Home</p>
      <p data-testid="counter">{'Count: ' + count}</p>
      <p data-testid="status">{status}</p>
      <button data-testid="inc" onClick={() => setCount(count + 1)}>Increment</button>
      <button
        data-testid="open-search"
        onClick={() => {
          const r = searchCatalog('ceramic');
          setStatus('Found ' + r.matches + ' of ' + r.total);
        }}
      >
        Open Search
      </button>
      <button
        data-testid="open-orders"
        onClick={() => {
          const r = searchOrders('linen');
          setStatus('Orders ' + r.matches);
        }}
      >
        Open Orders
      </button>
      <button
        data-testid="open-settings"
        onClick={() => {
          const r = searchSettings('oak');
          setStatus('Settings ' + r.matches);
        }}
      >
        Open Settings
      </button>
    </div>
  );
}
`
      : `import { useState } from 'react';

export function App() {
  const [count, setCount] = useState(0);
  const [status, setStatus] = useState('Ready');
  return (
    <div style={{ padding: 16 }}>
      <p>Storefront Home</p>
      <p data-testid="counter">{'Count: ' + count}</p>
      <p data-testid="status">{status}</p>
      <button data-testid="inc" onClick={() => setCount(count + 1)}>Increment</button>
      <button
        data-testid="open-search"
        onClick={() => {
          import('./heavy-search.js').then((m) => {
            const r = m.searchCatalog('ceramic');
            setStatus('Found ' + r.matches + ' of ' + r.total);
          });
        }}
      >
        Open Search
      </button>
      <button
        data-testid="open-orders"
        onClick={() => {
          import('./heavy-orders.js').then((m) => {
            const r = m.searchOrders('linen');
            setStatus('Orders ' + r.matches);
          });
        }}
      >
        Open Orders
      </button>
      <button
        data-testid="open-settings"
        onClick={() => {
          import('./heavy-settings.js').then((m) => {
            const r = m.searchSettings('oak');
            setStatus('Settings ' + r.matches);
          });
        }}
      >
        Open Settings
      </button>
    </div>
  );
}
`;

  return {
    'package.json': JSON.stringify({
      name: `bench-react-${mode}`,
      type: 'module',
      dependencies: { '@bake-native/react': 'workspace:*', react: '*' },
    }),
    'src/App.tsx': appSource,
    'src/heavy-search.js': heavySearch,
    'src/heavy-orders.js': heavyOrders,
    'src/heavy-settings.js': heavySettings,
  };
}

function measureArm(
  renderer: 'octane' | 'react',
  mode: 'eager' | 'lazy' | 'resumable' | 'resumable-idle',
  runs: number,
  warmup: number,
  tapTarget: 'search' | 'ui' = 'search',
): ArmResult {
  const id = tapTarget === 'ui' ? `${renderer}-${mode}-ui-tap` : `${renderer}-${mode}`;
  const root = mkdtempSync(join(tmpdir(), `bake-lazy-bench-${id}-`));
  try {
    symlinkSync(join(repo, 'node_modules'), join(root, 'node_modules'), 'junction');
    const fileMode = mode === 'eager' ? 'eager' : 'lazy';
    const files = renderer === 'octane' ? makeOctaneAppFiles(fileMode) : makeReactAppFiles(fileMode);
    for (const [rel, content] of Object.entries(files)) {
      const full = join(root, rel);
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, content);
    }

    // resumable comes from bake.config.ts: 'resumable' waits for the first input, 'resumable-idle' wakes after the baked frame.
    const resumable = mode === 'eager' || mode === 'lazy' ? false : mode === 'resumable' ? 'interaction' : true;
    writeFileSync(join(root, 'bake.config.ts'), `export default { resumable: ${JSON.stringify(resumable)} };\n`);
    const cliArgs = [bakeCli, 'build', '--root', root, '--target', 'mac', '--json'];
    const buildRes = spawnSync(process.execPath, cliArgs, { encoding: 'utf8', cwd: repo, maxBuffer: 32 * 1024 * 1024 });
    if (buildRes.status !== 0) {
      throw new Error(`Build failed for ${id}:\nSTDOUT: ${buildRes.stdout}\nSTDERR: ${buildRes.stderr}`);
    }
    const report = JSON.parse(buildRes.stdout);
    const macReport = report.targets?.mac;
    if (!macReport?.ok) {
      throw new Error(`Build target mac failed for ${id}: ${JSON.stringify(macReport?.errors ?? report, null, 2)}`);
    }

    const distDir = join(root, 'dist/mac');
    const hbcPath = join(distDir, 'app.hbc');
    const bootHbcBytes = statSync(hbcPath).size;
    const chunksDir = join(distDir, 'chunks');
    let lazyChunkCount = 0;
    let lazyChunksBytes = 0;
    if (existsSync(chunksDir)) {
      for (const name of readdirSync(chunksDir)) {
        if (name.endsWith('.hbc')) {
          lazyChunkCount++;
          lazyChunksBytes += statSync(join(chunksDir, name)).size;
        }
      }
    }

    const tapButtonLabel = tapTarget === 'ui' ? 'Increment' : 'Open Search';
    const headlessArgs = ['--bundle', hbcPath, '--tap-text', tapButtonLabel, '--second-tap'];
    if (mode === 'resumable-idle') headlessArgs.push('--advance-ms', '100');
    const rawSamples: any[] = [];
    const traces: BenchmarkTrace[] = [];
    const commitSha = getCommitSha();
    for (let i = 0; i < warmup + runs; i++) {
      const run = spawnSync(headlessBin, headlessArgs, {
        encoding: 'utf8',
      });
      if (run.status !== 0) {
        throw new Error(`bake_headless failed for ${id}: ${run.stderr}\n${run.stdout}`);
      }
      const parsed = JSON.parse(run.stdout.trim());
      if (i >= warmup) {
        rawSamples.push(parsed);
        traces.push(
          buildTraceFromHeadlessRun(parsed, {
            section: 'E',
            workload: 'resumability',
            armId: id,
            armName: `${renderer === 'octane' ? 'Octane' : 'React'} (${mode})`,
            shortName: id,
            platform: 'headless',
            commitSha,
            trialIndex: i - warmup,
            renderer,
            resumableMode: mode,
          }),
        );
      }
    }

    const derived = traces.map((t) => deriveResumabilityTrialFromTrace(t));
    const lastRaw = rawSamples[rawSamples.length - 1];
    const lastDerived = derived[derived.length - 1]!;
    const verifiedPostTap =
      Array.isArray(lastRaw.postTapTexts) &&
      (tapTarget === 'ui'
        ? lastRaw.postTapTexts.some((t: string) => t === 'Count: 1')
        : lastRaw.postTapTexts.some((t: string) => t.includes('Found ') && t.includes(' of 6000')));

    let loadedChunksBytes = bootHbcBytes;
    for (const rel of lastDerived.chunksLoaded) {
      const p = join(distDir, rel);
      if (existsSync(p)) loadedChunksBytes += statSync(p).size;
    }

    const repTrace = pickMedianTrace(traces, (t) => deriveResumabilityTrialFromTrace(t).jsReadyMs);
    const traceFileName = `${traceSlug(['e', 'resumability', id])}.trace.json`;
    writeTraceFile(join(tracesDirPath, traceFileName), repTrace);
    const traceSummary = extractTraceSummary(repTrace, `/benchmarks/traces/${traceFileName}`);
    const secondTapVals = derived.map((s) => s.secondInteractionMs).filter((v): v is number => v !== undefined);

    return {
      id,
      suite: 'heavy-feature',
      renderer,
      mode,
      bootHbcBytes,
      lazyChunkCount,
      lazyChunksBytes,
      loadedChunksBytes,
      ...(mode === 'resumable-idle'
        ? {
            idleWakeMs: percentile(
              derived.map((s) => s.idleWakeMs),
              0.5,
            ),
          }
        : {}),
      bakedLoaded: lastDerived.bakedLoaded,
      viewsCreatedOnAdopt: lastDerived.viewsCreatedOnAdopt,
      tapHandled: lastDerived.tapHandled,
      verifiedPostTap,
      chunksLoadedOnBoot: lastDerived.chunksLoadedOnBoot,
      chunksLoadedAfterTap: lastDerived.chunksLoadedAfterTap,
      runs,
      median: {
        bakedCommitMs: percentile(
          derived.map((s) => s.bakedCommitMs),
          0.5,
        ),
        hermesInitMs: percentile(
          derived.map((s) => s.hermesInitMs),
          0.5,
        ),
        evalBundleMs: percentile(
          derived.map((s) => s.evalBundleMs),
          0.5,
        ),
        postCommitMs: percentile(
          derived.map((s) => s.postCommitMs),
          0.5,
        ),
        jsReadyMs: percentile(
          derived.map((s) => s.jsReadyMs),
          0.5,
        ),
        interactionMs: percentile(
          derived.map((s) => s.interactionMs),
          0.5,
        ),
        ...(secondTapVals.length ? { secondTapMs: percentile(secondTapVals, 0.5) } : {}),
      },
      p95: {
        evalBundleMs: percentile(
          derived.map((s) => s.evalBundleMs),
          0.95,
        ),
        jsReadyMs: percentile(
          derived.map((s) => s.jsReadyMs),
          0.95,
        ),
        interactionMs: percentile(
          derived.map((s) => s.interactionMs),
          0.95,
        ),
      },
      traceSummary,
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function makeLargeMultiScreenReactFiles(
  screenCount: number,
  monolithic: boolean,
  screen19Version = 'v1',
): Record<string, string> {
  const files: Record<string, string> = {
    'package.json': JSON.stringify({
      name: `bench-react-${screenCount}screen-${monolithic ? 'mono' : 'split'}`,
      type: 'module',
      dependencies: { '@bake-native/react': 'workspace:*', react: '*', '@bake-native/react-router': '*', '@bake-native/screens': '*' },
    }),
  };
  const imports: string[] = [];
  const routes: string[] = [];
  for (let s = 0; s < screenCount; s++) {
    const name = `Screen${String(s).padStart(2, '0')}`;
    const ver = s === screenCount - 1 ? screen19Version : 'v1';
    // Each screen carries ~1,200 indexed records + module-level index build (simulating a realistic heavy feature screen).
    const heavyData = makeHeavyCatalogSource(1200, s * 13 + 1, `search${name}`);
    files[`src/screens/${name}.tsx`] = `import { useState } from 'react';
import { Pressable, Text, View } from '@bake-native/react';
${heavyData}
const PREINDEX_${s} = search${name}('oak').total;
export default function ${name}() {
  const [count, setCount] = useState(0);
  return (
    <View>
      <Text>{'${name} ${ver} (' + PREINDEX_${s} + ')'}</Text>
      <Text>{'Count: ' + count}</Text>
      <Pressable onPress={() => setCount((c) => c + 1)}>
        <Text>Increment</Text>
      </Pressable>
    </View>
  );
}
`;
    imports.push(`import ${name} from './screens/${name}';`);
    if (monolithic) {
      // Inline arrow wrapper keeps all 20 screens eagerly inlined into a single bundle (Before baseline).
      routes.push(`  route('/screen-${s}', { component: () => <${name} />${s === 0 ? ', default: true' : ''} }),`);
    } else {
      routes.push(`  route('/screen-${s}', { component: ${name}${s === 0 ? ', default: true' : ''} }),`);
    }
  }
  files['src/App.tsx'] = `import { createRouter, route, RouterProvider } from '@bake-native/react-router';
${imports.join('\n')}

const appRouter = createRouter([
${routes.join('\n')}
]);
export default function App() { return <RouterProvider router={appRouter} />; }
`;
  return files;
}

function makeLargeMultiScreenOctaneFiles(
  screenCount: number,
  monolithic: boolean,
  screen19Version = 'v1',
): Record<string, string> {
  const files: Record<string, string> = {
    'package.json': JSON.stringify({
      name: `bench-octane-${screenCount}screen-${monolithic ? 'mono' : 'split'}`,
      type: 'module',
      dependencies: { '@bake-native/octane': 'workspace:*', octane: '*', '@bake-native/octane-router': '*', '@bake-native/screens': '*' },
    }),
  };
  const imports: string[] = [];
  const routes: string[] = [];
  const eagerRefs: string[] = [];
  for (let s = 0; s < screenCount; s++) {
    const name = `Screen${String(s).padStart(2, '0')}`;
    const ver = s === screenCount - 1 ? screen19Version : 'v1';
    const heavyData = makeHeavyCatalogSource(1200, s * 13 + 1, `search${name}`);
    files[`src/screens/${name}.tsrx`] = `import { useState } from 'octane';
${heavyData}
const PREINDEX_${s} = search${name}('oak').total;
export function ${name}() @{
  const [count, setCount] = useState(0);
  <div>
    <p>{'${name} ${ver} (' + PREINDEX_${s} + ')'}</p>
    <p>{'Count: ' + count}</p>
    <button onClick={() => setCount(count + 1)}>Increment</button>
  </div>
}
`;
    imports.push(`import { ${name} } from './screens/${name}.tsrx';`);
    if (monolithic) {
      // Referencing the screen outside `route(..., { component })` keeps all 20 screens eagerly inlined (Before baseline).
      eagerRefs.push(name);
    }
    routes.push(`  route('/screen-${s}', { component: ${name}${s === 0 ? ', default: true' : ''} }),`);
  }
  const keepEager = monolithic ? `const __eager = [${eagerRefs.join(', ')}]; void __eager.length;\n` : '';
  files['src/App.tsrx'] = `import { createRouter, route, RouterProvider } from '@bake-native/octane-router';
${imports.join('\n')}
${keepEager}const appRouter = createRouter([
${routes.join('\n')}
]);
export function App() @{ <RouterProvider router={appRouter} /> }
`;
  return files;
}

function measureLargeMultiScreenArm(
  renderer: 'react' | 'octane',
  screenCount: number,
  variant: 'monolithic' | 'resumable-idle' | 'resumable-qrl',
  runs: number,
  warmup: number,
): ArmResult {
  const monolithic = variant === 'monolithic';
  const id = `${renderer}-${screenCount}screen-${variant}`;
  const buildOnce = (ver: string) => {
    const root = mkdtempSync(join(tmpdir(), `bake-large-bench-${id}-`));
    symlinkSync(join(repo, 'node_modules'), join(root, 'node_modules'), 'junction');
    const files =
      renderer === 'octane'
        ? makeLargeMultiScreenOctaneFiles(screenCount, monolithic, ver)
        : makeLargeMultiScreenReactFiles(screenCount, monolithic, ver);
    for (const [rel, content] of Object.entries(files)) {
      const full = join(root, rel);
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, content);
    }
    // resumable comes from bake.config.ts: 'resumable-qrl' waits for the first input, 'resumable-idle' wakes after the baked frame.
    const resumable = monolithic ? false : variant === 'resumable-qrl' ? 'interaction' : true;
    writeFileSync(join(root, 'bake.config.ts'), `export default { resumable: ${JSON.stringify(resumable)} };\n`);
    const cliArgs = [bakeCli, 'build', '--root', root, '--target', 'mac', '--json'];
    const buildRes = spawnSync(process.execPath, cliArgs, {
      encoding: 'utf8',
      cwd: repo,
      maxBuffer: 64 * 1024 * 1024,
    });
    if (buildRes.status !== 0) {
      rmSync(root, { recursive: true, force: true });
      throw new Error(`Build failed for ${id}:\nSTDOUT: ${buildRes.stdout}\nSTDERR: ${buildRes.stderr}`);
    }
    const distDir = join(root, 'dist/mac');
    const manifest = JSON.parse(readFileSync(join(distDir, 'manifest.json'), 'utf8'));
    return { root, distDir, manifest };
  };

  const b1 = buildOnce('v1');
  const b2 = buildOnce('v2');
  try {
    const hbcPath = join(b1.distDir, 'app.hbc');
    const bootHbcBytes = statSync(hbcPath).size;
    const chunksDir = join(b1.distDir, 'chunks');
    let lazyChunkCount = 0;
    let lazyChunksBytes = 0;
    if (existsSync(chunksDir)) {
      for (const name of readdirSync(chunksDir)) {
        if (name.endsWith('.hbc')) {
          lazyChunkCount++;
          lazyChunksBytes += statSync(join(chunksDir, name)).size;
        }
      }
    }

    // Measure exact Delta OTA bytes when ONLY the last screen changes (v1 -> v2).
    let otaDeltaBytes = 0;
    const files1: Record<string, string> = b1.manifest.files ?? {};
    const files2: Record<string, string> = b2.manifest.files ?? {};
    for (const [rel, sha] of Object.entries(files2)) {
      if (!rel.endsWith('.hbc')) continue;
      if (files1[rel] !== sha) {
        otaDeltaBytes += statSync(join(b2.distDir, rel)).size;
      }
    }

    const headlessArgs = ['--bundle', hbcPath, '--tap-text', 'Increment', '--second-tap'];
    if (variant === 'resumable-idle') headlessArgs.push('--advance-ms', '100');
    const rawSamples: any[] = [];
    const traces: BenchmarkTrace[] = [];
    const commitSha = getCommitSha();
    for (let i = 0; i < warmup + runs; i++) {
      const run = spawnSync(headlessBin, headlessArgs, { encoding: 'utf8' });
      if (run.status !== 0) {
        throw new Error(`bake_headless failed for ${id}: ${run.stderr}\n${run.stdout}`);
      }
      const parsed = JSON.parse(run.stdout.trim());
      if (i >= warmup) {
        rawSamples.push(parsed);
        traces.push(
          buildTraceFromHeadlessRun(parsed, {
            section: 'E',
            workload: 'resumability',
            armId: id,
            armName: `${renderer === 'octane' ? 'Octane' : 'React'} ${screenCount}-screen (${variant})`,
            shortName: id,
            platform: 'headless',
            commitSha,
            trialIndex: i - warmup,
            renderer,
            resumableMode: variant,
          }),
        );
      }
    }

    const derived = traces.map((t) => deriveResumabilityTrialFromTrace(t));
    const lastRaw = rawSamples[rawSamples.length - 1];
    const lastDerived = derived[derived.length - 1]!;
    let loadedChunksBytes = bootHbcBytes;
    for (const rel of lastDerived.chunksLoaded) {
      const p = join(b1.distDir, rel);
      if (existsSync(p)) loadedChunksBytes += statSync(p).size;
    }
    const verifiedPostTap = Array.isArray(lastRaw.postTapTexts) && lastRaw.postTapTexts.includes('Count: 1');

    const repTrace = pickMedianTrace(traces, (t) => deriveResumabilityTrialFromTrace(t).jsReadyMs);
    const traceFileName = `${traceSlug(['e', 'resumability', id])}.trace.json`;
    writeTraceFile(join(tracesDirPath, traceFileName), repTrace);
    const traceSummary = extractTraceSummary(repTrace, `/benchmarks/traces/${traceFileName}`);
    const secondTapVals = derived.map((s) => s.secondInteractionMs).filter((v): v is number => v !== undefined);

    return {
      id,
      suite: 'multi-screen-20',
      renderer,
      mode: monolithic ? 'eager' : variant === 'resumable-qrl' ? 'resumable-qrl' : 'resumable-idle',
      bootHbcBytes,
      lazyChunkCount,
      lazyChunksBytes,
      loadedChunksBytes,
      idleWakeMs: percentile(
        derived.map((s) => s.idleWakeMs),
        0.5,
      ),
      otaDeltaBytes,
      bakedLoaded: lastDerived.bakedLoaded,
      viewsCreatedOnAdopt:
        variant === 'resumable-idle' ? lastDerived.viewsCreatedOnIdleAdopt : lastDerived.viewsCreatedOnAdopt,
      tapHandled: lastDerived.tapHandled,
      verifiedPostTap,
      chunksLoadedOnBoot: lastDerived.chunksLoadedOnBoot,
      chunksLoadedAfterTap: lastDerived.chunksLoadedAfterTap,
      runs,
      median: {
        bakedCommitMs: percentile(
          derived.map((s) => s.bakedCommitMs),
          0.5,
        ),
        hermesInitMs: percentile(
          derived.map((s) => s.hermesInitMs),
          0.5,
        ),
        evalBundleMs: percentile(
          derived.map((s) => s.evalBundleMs),
          0.5,
        ),
        postCommitMs: percentile(
          derived.map((s) => s.postCommitMs),
          0.5,
        ),
        jsReadyMs: percentile(
          derived.map((s) => s.jsReadyMs),
          0.5,
        ),
        interactionMs: percentile(
          derived.map((s) => s.interactionMs),
          0.5,
        ),
        ...(secondTapVals.length ? { secondTapMs: percentile(secondTapVals, 0.5) } : {}),
      },
      p95: {
        evalBundleMs: percentile(
          derived.map((s) => s.evalBundleMs),
          0.95,
        ),
        jsReadyMs: percentile(
          derived.map((s) => s.jsReadyMs),
          0.95,
        ),
        interactionMs: percentile(
          derived.map((s) => s.interactionMs),
          0.95,
        ),
      },
      traceSummary,
    };
  } finally {
    rmSync(b1.root, { recursive: true, force: true });
    rmSync(b2.root, { recursive: true, force: true });
  }
}

function fmtKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

function fmtDelta(before: number, after: number): string {
  if (before === 0) return 'n/a';
  const pct = ((after - before) / before) * 100;
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}

function main() {
  if (!existsSync(headlessBin)) {
    console.error(
      `Missing ${headlessBin}. Build it first with:\n  cargo build --manifest-path native/rust/Cargo.toml --release -p bake-jsi --bin bake_headless`,
    );
    process.exit(2);
  }

  const args = process.argv.slice(2);
  let runs = 15;
  let warmup = 2;
  let savePath: string | null = null;
  let comparePath: string | null = null;
  let mergeLatest = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--runs' && args[i + 1]) runs = Number(args[++i]);
    else if (args[i] === '--warmup' && args[i + 1]) warmup = Number(args[++i]);
    else if (args[i] === '--save' && args[i + 1]) savePath = args[++i];
    else if (args[i] === '--compare' && args[i + 1]) comparePath = args[++i];
    else if (args[i] === '--merge-latest') mergeLatest = true;
  }

  const arms: ArmResult[] = [
    measureArm('octane', 'eager', runs, warmup, 'search'),
    measureArm('octane', 'lazy', runs, warmup, 'search'),
    measureArm('octane', 'resumable', runs, warmup, 'search'),
    measureArm('octane', 'resumable', runs, warmup, 'ui'),
    measureArm('react', 'eager', runs, warmup, 'search'),
    measureArm('react', 'lazy', runs, warmup, 'search'),
    measureArm('react', 'resumable', runs, warmup, 'search'),
    measureArm('react', 'resumable', runs, warmup, 'ui'),
    measureArm('react', 'resumable-idle', runs, warmup, 'ui'),
    measureLargeMultiScreenArm('octane', 20, 'monolithic', runs, warmup),
    measureLargeMultiScreenArm('octane', 20, 'resumable-idle', runs, warmup),
    measureLargeMultiScreenArm('octane', 20, 'resumable-qrl', runs, warmup),
    measureLargeMultiScreenArm('react', 20, 'monolithic', runs, warmup),
    measureLargeMultiScreenArm('react', 20, 'resumable-idle', runs, warmup),
  ];

  const payload = {
    timestamp: new Date().toISOString(),
    runs,
    warmup,
    arms,
  };

  console.log('\n=== BakeNative Boot Shell & Lazy Chunk (.hbc) Benchmark ===\n');
  console.log(
    '| Arm | Boot `app.hbc` | Lazy Chunks | Chunks @ Boot → Tap | Frame 0 `.baked` | Hermes Init | Boot Eval | **JS Ready (Dead-zone)** | First Tap | Adopt=0 / Post-Tap |',
  );
  console.log('| --- | ---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: | :---: |');
  for (const a of arms) {
    const extra =
      a.loadedChunksBytes !== undefined
        ? ` | wake ${a.idleWakeMs} ms, loaded ${fmtKb(a.loadedChunksBytes)} / ${fmtKb(a.bootHbcBytes + a.lazyChunksBytes)}, 1-screen OTA ${fmtKb(a.otaDeltaBytes ?? 0)}`
        : '';
    console.log(
      `| ${a.id} | ${fmtKb(a.bootHbcBytes)} | ${a.lazyChunkCount} (${fmtKb(a.lazyChunksBytes)}) | ${a.chunksLoadedOnBoot} → ${a.chunksLoadedAfterTap} | ${a.median.bakedCommitMs} ms | ${a.median.hermesInitMs} ms | ${a.median.evalBundleMs} ms | **${a.median.jsReadyMs} ms** (p95 ${a.p95.jsReadyMs}) | ${a.median.interactionMs} ms | ${a.viewsCreatedOnAdopt === 0 && a.verifiedPostTap ? 'PASS' : `FAIL (adopt=${a.viewsCreatedOnAdopt}, tap=${a.verifiedPostTap})`}${extra} |`,
    );
  }

  if (mergeLatest) {
    const jsonPath = process.env.BENCH_LATEST_JSON || latestJsonPath;
    const current = existsSync(jsonPath)
      ? JSON.parse(readFileSync(jsonPath, 'utf8'))
      : { schemaVersion: 1, updatedAt: new Date().toISOString().slice(0, 10), devices: {}, desktop: [] };
    current.updatedAt = new Date().toISOString().slice(0, 10);
    current.resumability = {
      updatedAt: new Date().toISOString().slice(0, 10),
      runner: 'bake_headless (cold OS process, real Hermes + Rolldown + .baked)',
      runs,
      warmup,
      arms,
    };
    const tmpPath = `${jsonPath}.tmp.${process.pid}`;
    writeFileSync(tmpPath, JSON.stringify(current, null, 2) + '\n', 'utf8');
    renameSync(tmpPath, jsonPath);
    console.log(`\nMerged Section E (Resumability) + traces into ${jsonPath}`);
  }

  if (savePath) {
    mkdirSync(dirname(resolve(savePath)), { recursive: true });
    writeFileSync(savePath, JSON.stringify(payload, null, 2) + '\n');
    console.log(`\nSaved benchmark snapshot to ${savePath}`);
  }

  if (comparePath && existsSync(comparePath)) {
    const baseline = JSON.parse(readFileSync(comparePath, 'utf8'));
    const byId = new Map<string, ArmResult>(baseline.arms.map((a: ArmResult) => [a.id, a]));
    console.log('\n=== BEFORE vs AFTER Comparison ===\n');
    console.log('| Arm | Boot `app.hbc` | Boot Eval (med) | **JS Ready / Dead-zone (med)** | First Tap (med) |');
    console.log('| --- | --- | --- | --- | --- |');
    for (const after of arms) {
      const before = byId.get(after.id);
      if (!before) continue;
      console.log(
        `| ${after.id} | ${fmtKb(before.bootHbcBytes)} → ${fmtKb(after.bootHbcBytes)} (${fmtDelta(before.bootHbcBytes, after.bootHbcBytes)}) | ${before.median.evalBundleMs} → ${after.median.evalBundleMs} ms (${fmtDelta(before.median.evalBundleMs, after.median.evalBundleMs)}) | **${before.median.jsReadyMs} → ${after.median.jsReadyMs} ms (${fmtDelta(before.median.jsReadyMs, after.median.jsReadyMs)})** | ${before.median.interactionMs} → ${after.median.interactionMs} ms |`,
      );
    }
  }
}

main();
