// bake add / bake diff / bake upgrade / bake remove: registry modules in an app (docs/design/bake-add.md).
//
// Every function takes the app root and a `log(line)`, returns a summary object (the CLI prints
// it with --json) and throws an Error whose message is what the user sees. Nothing here
// overwrites a file the app changed: `add` refuses, `upgrade` merges three ways (base: the
// version in the lock) and leaves conflict markers, which the build then refuses.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { diffStat, merge3, unifiedDiff } from './merge.ts';
import {
  ALL_TARGETS,
  LOCK_FILE,
  MODULES_DIR,
  OFFICIAL,
  compareVersions,
  filesFor,
  lockEntry,
  moduleDir,
  normalize,
  openRegistry,
  parseRequest,
  readLock,
  registryLocation,
  satisfies,
  sha256,
  writeLock,
  type LockEntry,
  type ModulesLock,
  type OpenedRegistry,
  type RegistryItem,
  type RegistryKind,
  type RegistryLocation,
} from './registry.ts';

export interface RegistryContext {
  root: string;
  registries?: Record<string, RegistryLocation>;
  repo?: string | null;
  registry?: string | null;
}

export interface AddModulesContext extends RegistryContext {
  targets: string[];
  overwrite?: boolean;
  dryRun?: boolean;
  bakeVersion?: string;
  log?: (line: string) => void;
}

export interface DiffModulesContext extends RegistryContext {
  targets: string[];
  stat?: boolean;
  log?: (line: string) => void;
}

export interface UpgradeModulesContext extends RegistryContext {
  targets: string[];
  dryRun?: boolean;
  to?: string;
  bakeVersion?: string;
  log?: (line: string) => void;
}

export interface RemoveModuleContext {
  root: string;
  force?: boolean;
  dryRun?: boolean;
  log?: (line: string) => void;
}

interface AddFileChange {
  path: string;
  op: string;
  stat?: string;
  content?: string;
  before?: string | null;
}

interface AddModuleResult {
  name: string;
  module: string;
  kind: RegistryKind;
  version: string;
  registry: string;
  platforms: string[];
  unsupported: string[];
  files: { path: string; op: string; stat?: string }[];
}

interface DiffChange {
  path: string;
  op: string;
  stat: string;
  patch?: string;
}

interface DiffModuleResult {
  name: string;
  version: string;
  /** `version`, or `version+dirty.<hash>` when the app edited its copy (bake status). */
  label: string;
  latest: string;
  local: DiffChange[];
  upstream: DiffChange[];
  missing: string[];
  own: string[];
}

/** A registry module as the app has it now, against the version the lock recorded (`bake status`). */
export interface ModuleStatus {
  name: string;
  module: string | null;
  registry: string;
  /** The version the lock recorded: the base the app's copy came from. */
  version: string;
  /** Whether the folder differs from that version: an edited, deleted or added file. */
  dirty: boolean;
  /** Locked files whose text differs from the registry's. */
  modified: string[];
  /** Locked files the app deleted. */
  deleted: string[];
  /** Files in the folder the lock does not list: the app's own additions. */
  own: string[];
  /**
   * `2.1.0` for an untouched copy, `2.1.0+dirty.<8 hex>` for an edited one: the version it came from
   * and, as semver build metadata, a hash of the app's files, so two different edits of one version
   * have two labels.
   */
  label: string;
}

interface UpgradeFileResult {
  op: string;
  text: string | null;
  note?: string;
  conflicts?: number;
}

interface UpgradeFileEntry extends UpgradeFileResult {
  path: string;
  stat: string;
}

interface UpgradeModuleResult {
  name: string;
  from: string;
  to: string;
  files: Omit<UpgradeFileEntry, 'text'>[];
  conflicts: number;
}

const rel = (root: string, p: string): string => relative(root, p).split(sep).join('/');
const read = (file: string): string | null => (existsSync(file) ? normalize(readFileSync(file, 'utf8')) : null);
const stat = (before: string | null | undefined, after: string | null | undefined): string => {
  const { added, removed } = diffStat(before ?? '', after ?? '');
  return `+${added} -${removed}`;
};

/**
 * Opens registries by location once per command. `ctx`: { root, registries (bake.config.ts),
 * repo (the checkout bake runs from, for the official registry), registry (--registry) }.
 */
function registries(ctx: RegistryContext) {
  const open = new Map<string, Promise<OpenedRegistry>>();
  /** The registry of a lock entry or request: { reg, label } (label: what the lock records). */
  return async function get(alias?: string | null): Promise<{ reg: OpenedRegistry; label: string }> {
    const label = ctx.registry ?? alias ?? OFFICIAL;
    const location =
      ctx.registry ?? registryLocation(alias ?? OFFICIAL, { registries: ctx.registries, repo: ctx.repo });
    const key = typeof location === 'string' ? location : location.url;
    if (!open.has(key)) open.set(key, openRegistry(location, { cwd: ctx.root, label }));
    return { reg: await open.get(key)!, label };
  };
}

/** The base item of a locked module: the registry's copy of the locked version, checked against the lock. */
async function lockedItem(
  reg: OpenedRegistry,
  name: string,
  entry: LockEntry,
): Promise<RegistryItem & { sha256: string }> {
  const item = await reg.item(name, entry.version);
  if (entry.sha256 && item.sha256 !== entry.sha256) {
    throw new Error(
      `${name}@${entry.version} in registry ${reg.label} is not the one ${LOCK_FILE} recorded (sha256 ${item.sha256.slice(0, 12)}…, locked ${entry.sha256.slice(0, 12)}…): a published version changed in place. Do not trust it; ask the registry's owner, or pin another registry with --registry.`,
    );
  }
  return item;
}

// ---------------------------------------------------------------- add

/**
 * Copies modules into native/<name>/. `requests`: ['clipboard', 'acme/camera@1.2.0'].
 * `ctx`: { root, targets, registries, repo, registry, overwrite, dryRun, bakeVersion, log }.
 */
export async function addModules(
  requests: string[],
  ctx: AddModulesContext,
): Promise<{ added: AddModuleResult[]; warnings: string[] }> {
  const { root, targets, log = () => {} } = ctx;
  const get = registries(ctx);
  const lock = readLock(root);
  const queue = requests.map((r) => ({ ...parseRequest(r), requested: true }));
  const done = new Set<string>();
  const results: AddModuleResult[] = [];
  const warnings: string[] = [];
  while (queue.length) {
    const req = queue.shift()!;
    if (done.has(req.name)) continue;
    done.add(req.name);
    const locked = lock.modules[req.name];
    // A dependency the app already has stays as it is (bake upgrade moves it).
    if (!req.requested && locked) continue;
    const { reg, label } = await get(req.registry ?? (locked && !ctx.registry ? locked.registry : null));
    const item = await reg.item(req.name, req.version ?? undefined);
    if (ctx.bakeVersion && !satisfies(ctx.bakeVersion, item.bake)) {
      throw new Error(
        `${item.name}@${item.version} needs bake ${item.bake}; this is @bake-native/core ${ctx.bakeVersion} (update @bake-native/core, or add an older version: bake add ${item.name}@<version>)`,
      );
    }
    if (locked && locked.version !== item.version && !ctx.overwrite) {
      throw new Error(
        `${item.name}@${locked.version} is already in ${MODULES_DIR}/${item.name}: bake module upgrade ${item.name} merges ${item.version} into it (bake module diff ${item.name} shows the changes first)`,
      );
    }
    const unsupported = targets.filter((t) => !item.platforms.includes(t));
    if (unsupported.length) {
      warnings.push(
        `${item.name}@${item.version} has no ${unsupported.join(', ')} implementation (it implements ${item.platforms.join(', ') || 'no target'}): a ${unsupported.join(' or ')} build that calls native.${item.module} fails until native/${item.name} has one`,
      );
    }
    const dir = moduleDir(root, item.name);
    const files = filesFor(item.files, targets);
    const changes: AddFileChange[] = [];
    const blocked: string[] = [];
    for (const f of files) {
      const dest = join(dir, f.path);
      const local = read(dest);
      if (local === f.content) {
        changes.push({ path: f.path, op: '=' });
        continue;
      }
      if (local !== null && !ctx.overwrite) {
        // Adding a module again (e.g. for a target added since) keeps the app's edits of the files it
        // took before; a file the lock does not know is the app's own and is not overwritten.
        if (locked?.version === item.version && f.path in locked.files) {
          changes.push({ path: f.path, op: 'kept' });
          continue;
        }
        blocked.push(f.path);
        continue;
      }
      changes.push({
        path: f.path,
        op: local === null ? 'A' : 'M',
        stat: stat(local, f.content),
        content: f.content,
        before: local,
      });
    }
    if (blocked.length) {
      throw new Error(
        `${MODULES_DIR}/${item.name}: ${blocked.join(', ')} ${blocked.length === 1 ? 'differs' : 'differ'} from ${item.name}@${item.version} and would be overwritten; pass --overwrite to replace ${blocked.length === 1 ? 'it' : 'them'} with the registry's copy`,
      );
    }
    if (!ctx.dryRun) {
      for (const c of changes.filter((c) => c.op === 'A' || c.op === 'M')) {
        mkdirSync(dirname(join(dir, c.path)), { recursive: true });
        writeFileSync(join(dir, c.path), c.content!);
      }
      // Files of other targets taken earlier stay locked (they are still on disk).
      const keep = Object.keys(locked?.version === item.version ? locked.files : {}).filter((p) =>
        existsSync(join(dir, p)),
      );
      lock.modules[item.name] = lockEntry(item, label, [...new Set([...files.map((f) => f.path), ...keep])]);
      writeLock(root, lock);
    }
    results.push({
      name: item.name,
      module: item.module,
      kind: item.kind ?? 'module',
      version: item.version,
      registry: label,
      platforms: item.platforms,
      unsupported,
      files: changes.map(({ content, before, ...c }) => c),
    });
    for (const d of item.dependencies)
      if (!done.has(d)) queue.push({ registry: req.registry, name: d, version: null, requested: false });
  }
  for (const r of results) {
    log(
      `${ctx.dryRun ? 'would add' : '✓'} ${r.name}@${r.version}  (${r.module}; ${r.registry}; implements ${r.platforms.join(', ')})`,
    );
    for (const f of r.files)
      log(
        `    ${f.op} ${MODULES_DIR}/${r.name}/${f.path}${f.stat ? `  (${f.stat})` : f.op === '=' ? '  (unchanged)' : ''}`,
      );
  }
  for (const w of warnings) log(`warning: ${w}`);
  if (results.length && !ctx.dryRun) {
    log(`    ${LOCK_FILE} records ${results.map((r) => `${r.name}@${r.version}`).join(', ')}`);
    for (const item of results) {
      const entry = item.kind === 'view' ? '' : `/${item.module}.native`;
      log(`    import { ${item.module} } from '../${MODULES_DIR}/${item.name}${entry}'`);
    }
    log(
      'Rebuild the app. Greenfield templates register linked items automatically. Brownfield hosts register them before loading the bundle.',
    );
  }
  return { added: results, warnings };
}

// ---------------------------------------------------------------- diff

/** The modules a command acts on: `name` (must be locked) or every locked module. */
function selected(lock: ModulesLock, name?: string | null): string[] {
  if (!name) return Object.keys(lock.modules).sort();
  if (!lock.modules[name]) throw new Error(`${name} is not in ${LOCK_FILE} (bake add ${name} adds it)`);
  return [name];
}

/** Files of the app's module folder that the lock does not list (the app's own additions). */
function untracked(dir: string, entry: LockEntry): string[] {
  if (!existsSync(dir)) return [];
  const walk = (d: string): string[] =>
    readdirSync(d).flatMap((e) => (statSync(join(d, e)).isDirectory() ? walk(join(d, e)) : [rel(dir, join(d, e))]));
  return walk(dir)
    .filter((p) => !(p in entry.files))
    .sort();
}

/**
 * Local edits against the locked version, and the registry's changes from the locked version
 * to its latest (for the app's targets). `ctx`: { root, targets, registries, repo, registry,
 * stat (no patches), log }.
 */
export async function diffModules(
  name: string | null | undefined,
  ctx: DiffModulesContext,
): Promise<{ modules: DiffModuleResult[] }> {
  const { root, targets, log = () => {} } = ctx;
  const lock = readLock(root);
  const get = registries(ctx);
  const out: DiffModuleResult[] = [];
  for (const n of selected(lock, name)) {
    const entry = lock.modules[n]!;
    const { reg } = await get(ctx.registry ? null : entry.registry);
    const base = await lockedItem(reg, n, entry);
    const latestVersion = reg.entry(n).latest;
    const latest = latestVersion === entry.version ? base : await reg.item(n, latestVersion);
    const dir = moduleDir(root, n);
    const local: DiffChange[] = [];
    for (const f of base.files.filter((f) => f.path in entry.files)) {
      const text = read(join(dir, f.path));
      if (text === f.content) continue;
      local.push({
        path: f.path,
        op: text === null ? 'D' : 'M',
        stat: stat(f.content, text),
        ...(ctx.stat
          ? {}
          : {
              patch: unifiedDiff(f.content, text, {
                from: `a/${f.path} (${n}@${entry.version})`,
                to: `b/${f.path} (local)`,
              }),
            }),
      });
    }
    const upstream: DiffChange[] = [];
    if (latest !== base) {
      const want = filesFor(latest.files, targets);
      const paths = [
        ...new Set([...want.map((f) => f.path), ...base.files.filter((f) => f.path in entry.files).map((f) => f.path)]),
      ].sort();
      for (const p of paths) {
        const a = base.files.find((f) => f.path === p)?.content ?? null;
        const b = want.find((f) => f.path === p)?.content ?? null;
        if (a === b) continue;
        upstream.push({
          path: p,
          op: a === null ? 'A' : b === null ? 'D' : 'M',
          stat: stat(a, b),
          ...(ctx.stat
            ? {}
            : {
                patch: unifiedDiff(a, b, {
                  from: `a/${p} (${n}@${entry.version})`,
                  to: `b/${p} (${n}@${latestVersion})`,
                }),
              }),
        });
      }
    }
    // Files of a target the app declares that the add did not copy (a target added later).
    const missing = filesFor(base.files, targets)
      .filter((f) => !(f.path in entry.files) && !existsSync(join(dir, f.path)))
      .map((f) => f.path);
    const own = untracked(dir, entry);
    const label = moduleStatus(root, n)[0]!.label;
    out.push({ name: n, version: entry.version, label, latest: latestVersion, local, upstream, missing, own });
    const state = [
      local.length ? `${local.length} local change${local.length === 1 ? '' : 's'}` : 'no local changes',
      latestVersion === entry.version ? 'up to date' : `${latestVersion} available`,
    ].join(', ');
    log(`${n}  ${label}${latestVersion === entry.version ? '' : ` → ${latestVersion}`}  (${state})`);
    if (local.length) {
      log(`  local changes against ${n}@${entry.version}:`);
      for (const c of local) log(`    ${c.op} ${MODULES_DIR}/${n}/${c.path}  (${c.stat})`);
    }
    if (upstream.length) {
      log(`  registry changes ${entry.version} → ${latestVersion}:`);
      for (const c of upstream) log(`    ${c.op} ${c.path}  (${c.stat})`);
    }
    if (missing.length) log(`  not copied (a target added since): ${missing.join(', ')}; bake add ${n} copies them`);
    if (own.length) log(`  the app's own files (not from the registry): ${own.join(', ')}`);
    if (!ctx.stat) {
      for (const c of [...local, ...upstream]) if (c.patch) log(c.patch.trimEnd());
    }
  }
  if (!out.length) log(`no registry modules (${LOCK_FILE} lists none)`);
  return { modules: out };
}

// ---------------------------------------------------------------- status

/** `2.1.0`, or `2.1.0+dirty.<8 hex of the app's files>` when the app edited its copy. */
export function versionLabel(version: string, localHash: string | null): string {
  return localHash ? `${version}+dirty.${localHash.slice(0, 8)}` : version;
}

/**
 * Each locked module (or `name`) against the version it came from, from the lock's hashes alone (no
 * registry): which files the app modified, deleted or added, and the label `bake status`, `bake diff`
 * and the native fingerprint print for it.
 */
export function moduleStatus(root: string, name?: string | null): ModuleStatus[] {
  const lock = readLock(root);
  return selected(lock, name).map((n) => {
    const entry = lock.modules[n]!;
    const dir = moduleDir(root, n);
    const modified: string[] = [];
    const deleted: string[] = [];
    const present: [string, string][] = [];
    for (const [p, h] of Object.entries(entry.files).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
      const text = read(join(dir, p));
      if (text === null) {
        deleted.push(p);
        continue;
      }
      const local = sha256(text);
      if (local !== h) modified.push(p);
      present.push([p, local]);
    }
    const own = untracked(dir, entry);
    for (const p of own) present.push([p, sha256(read(join(dir, p)) ?? '')]);
    const dirty = modified.length > 0 || deleted.length > 0 || own.length > 0;
    // The app's copy as it is: every file it has, by path and hash, and the ones it deleted.
    const localHash = dirty
      ? sha256(
          [
            ...present.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([p, h]) => `${p}\0${h}`),
            ...deleted.map((p) => `${p}\0-`),
          ].join('\n'),
        )
      : null;
    return {
      name: n,
      module: entry.module ?? null,
      registry: entry.registry,
      version: entry.version,
      dirty,
      modified,
      deleted,
      own,
      label: versionLabel(entry.version, localHash),
    };
  });
}

/** bake status: each registry module's version and whether the app edited it. */
export function statusModules(
  name: string | null | undefined,
  { root, log = () => {} }: { root: string; log?: (line: string) => void },
): { modules: ModuleStatus[] } {
  const modules = moduleStatus(root, name);
  const width = Math.max(0, ...modules.map((m) => m.name.length));
  const labelWidth = Math.max(0, ...modules.map((m) => m.label.length));
  for (const m of modules) {
    const parts = [
      m.modified.length ? `modified: ${m.modified.join(', ')}` : '',
      m.deleted.length ? `deleted: ${m.deleted.join(', ')}` : '',
      m.own.length ? `added: ${m.own.join(', ')}` : '',
    ].filter(Boolean);
    log(`${m.name.padEnd(width)}  ${m.label.padEnd(labelWidth)}  ${m.dirty ? `dirty (${parts.join('; ')})` : 'clean'}`);
  }
  if (!modules.length) log(`no registry modules (${LOCK_FILE} lists none)`);
  else if (modules.some((m) => m.dirty))
    log(
      'bake module diff <name> shows the edits; of them, only a spec (<Name>.native.ts) edit can change the OTA fingerprint',
    );
  return { modules };
}

// ---------------------------------------------------------------- upgrade

/**
 * Merges the registry's latest version (or `to`) into each selected module: three ways, with the
 * locked version as the base. Conflicts are written with markers, the lock moves to the new
 * version, and the result says so (the CLI exits 1; the build refuses the markers). `dryRun`
 * writes nothing. `ctx`: { root, targets, registries, repo, registry, dryRun, to, bakeVersion, log }.
 */
export async function upgradeModules(
  name: string | null | undefined,
  ctx: UpgradeModulesContext,
): Promise<{ modules: UpgradeModuleResult[]; conflicts: number }> {
  if (ctx.to && !name) {
    throw new Error('--to requires a module name (bake module upgrade <name> --to <version>).');
  }
  const { root, targets, log = () => {} } = ctx;
  const lock = readLock(root);
  const get = registries(ctx);
  const out: UpgradeModuleResult[] = [];
  for (const n of selected(lock, name)) {
    const entry = lock.modules[n]!;
    const { reg, label } = await get(ctx.registry ? null : entry.registry);
    const base = await lockedItem(reg, n, entry);
    const target = ctx.to ?? reg.entry(n).latest;
    if (compareVersions(target, entry.version) <= 0) {
      if (target !== entry.version)
        throw new Error(
          `${n}: ${target} is older than the locked ${entry.version} (bake module upgrade does not go back; bake add ${n}@${target} --overwrite replaces the module)`,
        );
      log(`${n}@${entry.version}  up to date`);
      out.push({ name: n, from: entry.version, to: entry.version, files: [], conflicts: 0 });
      continue;
    }
    const next = await reg.item(n, target);
    if (ctx.bakeVersion && !satisfies(ctx.bakeVersion, next.bake))
      throw new Error(`${n}@${target} needs bake ${next.bake}; this is @bake-native/core ${ctx.bakeVersion}`);
    const dir = moduleDir(root, n);
    const want = filesFor(next.files, targets);
    const deleted = Object.keys(entry.files).filter((p) => !existsSync(join(dir, p)));
    if (deleted.length)
      throw new Error(
        `${MODULES_DIR}/${n}: ${deleted.join(', ')} ${deleted.length === 1 ? 'was' : 'were'} deleted; restore ${deleted.length === 1 ? 'it' : 'them'} (bake add ${n} --overwrite) or remove the module (bake module remove ${n}) before upgrading`,
      );
    const labels = { ours: `local (${MODULES_DIR}/${n})`, base: `${n}@${entry.version}`, theirs: `${n}@${target}` };
    const files: UpgradeFileEntry[] = [];
    const paths = [...new Set([...Object.keys(entry.files), ...want.map((f) => f.path)])].sort();
    for (const p of paths) {
      const b = p in entry.files ? (base.files.find((f) => f.path === p)?.content ?? null) : null;
      const theirs = want.find((f) => f.path === p)?.content ?? null;
      const local = read(join(dir, p));
      let result: UpgradeFileResult;
      if (theirs === null) {
        // Gone from the registry (or not for the app's targets any more).
        result =
          local === b
            ? { op: 'D', text: null }
            : {
                op: 'kept',
                text: local,
                note: `removed in ${n}@${target}; kept your edited copy (now the app's own file)`,
              };
      } else if (local === null) result = { op: 'A', text: theirs };
      else if (local === theirs) result = { op: '=', text: local };
      else if (b === null) {
        // New in the registry, but the app already has a file there: both sides added it.
        const m = merge3('', local, theirs, labels);
        result = { op: m.conflicts ? 'C' : 'M', text: m.text, conflicts: m.conflicts };
      } else if (local === b) result = { op: 'M', text: theirs };
      else if (theirs === b) result = { op: 'kept', text: local, note: 'your edit; the registry did not change it' };
      else {
        const m = merge3(b, local, theirs, labels);
        result = { op: m.conflicts ? 'C' : 'merged', text: m.text, conflicts: m.conflicts };
      }
      files.push({ path: p, ...result, stat: stat(local, result.text) });
    }
    const conflicts = files.reduce((k, f) => k + (f.conflicts ?? 0), 0);
    if (!ctx.dryRun) {
      for (const f of files) {
        const dest = join(dir, f.path);
        if (f.text === null) {
          if (existsSync(dest)) rmSync(dest);
          continue;
        }
        if (read(dest) === f.text) continue;
        mkdirSync(dirname(dest), { recursive: true });
        writeFileSync(dest, f.text);
      }
      lock.modules[n] = lockEntry(
        next,
        entry.registry ?? label,
        want.map((f) => f.path),
      );
      writeLock(root, lock);
    }
    out.push({ name: n, from: entry.version, to: target, files: files.map(({ text, ...f }) => f), conflicts });
    log(
      `${ctx.dryRun ? 'would upgrade' : conflicts ? '✗' : '✓'} ${n}  ${entry.version} → ${target}${conflicts ? `  (${conflicts} conflict${conflicts === 1 ? '' : 's'})` : ''}`,
    );
    for (const f of files.filter((f) => f.op !== '=')) {
      log(
        `    ${f.op.padEnd(6)} ${MODULES_DIR}/${n}/${f.path}  (${f.stat})${f.note ? `  ${f.note}` : ''}${f.conflicts ? `  ${f.conflicts} conflict${f.conflicts === 1 ? '' : 's'}` : ''}`,
      );
    }
  }
  const conflicted = out.filter((m) => m.conflicts);
  if (conflicted.length) {
    log(
      `${ctx.dryRun ? 'would leave' : 'left'} conflict markers (<<<<<<< local … >>>>>>> registry) in ${conflicted.map((m) => `${MODULES_DIR}/${m.name}`).join(', ')}: resolve them, then build (bake build refuses a module file with markers)`,
    );
  }
  return { modules: out, conflicts: conflicted.length };
}

// ---------------------------------------------------------------- remove

/** Removes a registry module: its folder (refusing edited files without `force`) and its lock entry. */
export function removeModule(
  name: string,
  { root, force = false, dryRun = false, log = () => {} }: RemoveModuleContext,
): { removed: string } {
  const lock = readLock(root);
  const entry = lock.modules[name];
  if (!entry) throw new Error(`${name} is not in ${LOCK_FILE}`);
  const dir = moduleDir(root, name);
  const edited = Object.entries(entry.files)
    .filter(([p, h]) => existsSync(join(dir, p)) && sha256(readFileSync(join(dir, p), 'utf8')) !== h)
    .map(([p]) => p);
  const own = untracked(dir, entry);
  if ((edited.length || own.length) && !force) {
    throw new Error(
      `${MODULES_DIR}/${name} has ${[edited.length ? `edited files (${edited.join(', ')})` : '', own.length ? `files of the app's own (${own.join(', ')})` : ''].filter(Boolean).join(' and ')}: pass --force to delete them too`,
    );
  }
  if (!dryRun) {
    rmSync(dir, { recursive: true, force: true });
    delete lock.modules[name];
    writeLock(root, lock);
  }
  log(`${dryRun ? 'would remove' : '✓ removed'} ${MODULES_DIR}/${name} (${name}@${entry.version})`);
  return { removed: name };
}

export { ALL_TARGETS };
