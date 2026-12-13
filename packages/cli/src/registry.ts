// Native module registries and the app's lock (docs/design/bake-add.md).
//
// A registry is static files under one base URL or directory: `index.json` (every module, every
// version, each file's sha256) and one item per version, `<name>/<version>.json`, that holds the
// files' text. It is served from a directory or any static HTTP host. The official one is this
// repository's `registry/r/`, built from the sources in `registry/modules/<name>/` by
// `bake registry build` and served by the docs site at https://bake-native.com/r/bake. A published version never changes:
// the build refuses to rewrite one, and `bake add` / `bake diff` / `bake upgrade` check every hash.
//
// In an app, `bake add` copies a module's spec and the implementations of the app's targets to
// `native/<name>/` and records what it copied in `bake-modules.json` (the lock: registry, version,
// the item's hash and each copied file's registry hash). The app owns the files; the glue
// (registration, type conversion, thread hops) is generated from them on every build.
//
// Platforms come from file names, never from a list in the metadata:
//   <Name>.native.ts   the spec (every target)
//   *.web.ts|js        web          *.ios.swift  ios          *.mac.swift  mac
//   *.swift            ios, mac     *.kt         android      *.rs         windows
// Tests (`*Tests.swift`, `*Test.kt`, `*_test.rs`, `*.test.ts`) follow their language but do not
// count as an implementation; other files (README.md) go with every target.

import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hasConflictMarkers } from './merge.ts';
import { declaredPaths, NativeDepsError, readNativeDeps } from './native-deps.ts';
import { readViewSpec } from './native-views.ts';

export const REGISTRY_FORMAT = 2;
export const LOCK_FORMAT = 1;
export const LOCK_FILE = 'bake-modules.json';
const LEGACY_LOCK_FILE = 'oct-modules.json'; // bake-legacy-name
/** Where modules go in an app: native/<name>/. */
export const MODULES_DIR = 'native';
/** native/<name> names that are not modules (native/views holds the app's native view specs). */
const RESERVED = new Set(['views', 'generated']);
/** The official registry's alias (bake.config.ts `registries` adds others). */
export const OFFICIAL = 'bakenative';
/** The official registry when bake does not run from a checkout: this repository's registry/, which the docs site serves (docs/scripts/copy-registry.ts). */
export const OFFICIAL_URL = 'https://bake-native.com/r/bake';
export const NATIVE_TARGETS = ['ios', 'android', 'mac', 'windows'];
export const ALL_TARGETS = ['web', ...NATIVE_TARGETS];

const NAME = /^[a-z][a-z0-9-]*$/;
const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

export type RegistryKind = 'module' | 'view';

export type ModuleFileRole = 'spec' | 'client' | 'impl' | 'test' | 'doc';

export interface ClassifiedFile {
  role: ModuleFileRole;
  platforms: string[];
}

export interface ModuleFile extends ClassifiedFile {
  path: string;
}

export interface RegistryIndexFile extends ModuleFile {
  sha256: string;
}

export interface RegistryItemFile extends RegistryIndexFile {
  content: string;
}

export interface ModuleMeta {
  $schema?: string;
  name: string;
  version: string;
  description: string;
  kind?: RegistryKind;
  bake?: string;
  oct?: string; // bake-legacy-name
  dependencies?: string[];
}

export interface RegistryItem {
  format: number;
  name: string;
  module: string;
  kind?: RegistryKind;
  version: string;
  description: string;
  bake?: string;
  oct?: string; // bake-legacy-name
  dependencies: string[];
  platforms: string[];
  files: RegistryItemFile[];
  sha256?: string;
}

export interface RegistryIndexVersion {
  module: string;
  kind?: RegistryKind;
  description: string;
  bake?: string;
  dependencies: string[];
  platforms: string[];
  files: RegistryIndexFile[];
  sha256: string;
}

export interface RegistryIndexModule {
  latest: string;
  description: string;
  versions: Record<string, RegistryIndexVersion>;
}

export interface RegistryIndex {
  $comment?: string;
  format: number;
  name?: string;
  modules: Record<string, RegistryIndexModule>;
}

export type RegistryLocation = string | { url: string; headers?: Record<string, string> };

export interface OpenRegistryEntry extends RegistryIndexVersion {
  name: string;
  version: string;
  latest: string;
}

export interface OpenedRegistry {
  base: string;
  label: string;
  index: RegistryIndex;
  entry(name: string, version?: string): OpenRegistryEntry;
  item(name: string, version?: string): Promise<RegistryItem & { sha256: string }>;
}

export interface LockEntry {
  registry: string;
  module: string;
  kind?: RegistryKind;
  version: string;
  sha256?: string;
  files: Record<string, string>;
}

export interface ModulesLock {
  $comment?: string;
  format: number;
  modules: Record<string, LockEntry>;
}

export interface AppModule {
  name: string;
  module: string;
  kind: RegistryKind;
  dir: string;
  files: ModuleFile[];
  platforms: string[];
}

export const sha256 = (text: string): string => createHash('sha256').update(normalize(text)).digest('hex');
/** Text as the registry stores and hashes it: LF line ends (a CRLF checkout is the same file). */
export const normalize = (text: unknown): string => String(text).replace(/\r\n/g, '\n');

// ---------------------------------------------------------------- file roles

/** The greenfield GPUI view factory is shared by macOS and Windows. */
export const desktopViewDefinition = (text: string) => /^\s*pub\s+fn\s+definition\s*\(/m.test(text);

/** Keep the hashes of published Windows-only placeholders that have no GPUI factory. */
function desktopViewPlatforms<T extends ModuleFile>(files: T[], read: (file: T) => string) {
  const rust = files.filter((f) => f.path.endsWith('.rs'));
  if (rust.some((f) => f.role === 'impl' && desktopViewDefinition(read(f))))
    for (const f of rust) f.platforms = ['mac', 'windows'];
}

/**
 * The role and platforms of a module file by its name: { role: 'spec' | 'client' | 'impl' | 'test' | 'doc',
 * platforms: string[] } (spec, client, and doc: every target).
 */
export function classify(path: string, kind: RegistryKind = 'module'): ClassifiedFile {
  const base = path.split('/').pop()!;
  if (/\.native\.ts$/.test(base)) return { role: 'spec', platforms: [...ALL_TARGETS] };
  // A view can implement its fallback using renderer primitives on every target.
  if (kind === 'view' && /\.portable\.ts$/.test(base)) return { role: 'impl', platforms: [...ALL_TARGETS] };
  const test =
    /(Tests?\.swift|Test\.kt|_test\.rs|\.test\.[cm]?[jt]sx?)$/.test(base) || path.split('/').includes('tests');
  const lang = /\.web\.[cm]?[jt]sx?$/.test(base)
    ? ['web']
    : /\.test\.[cm]?[jt]sx?$/.test(base)
      ? ['web']
      : /\.ios\.swift$/.test(base)
        ? ['ios']
        : /\.mac\.swift$/.test(base)
          ? ['mac']
          : /\.swift$/.test(base)
            ? ['ios', 'mac']
            : /\.kt$/.test(base)
              ? ['android']
              : /\.rs$/.test(base)
                ? ['windows']
                : null;
  if (!lang) {
    if (/\.(tsx|jsx|tsrx)$/.test(base) || (kind === 'view' && /\.ts$/.test(base))) {
      return { role: 'client', platforms: [...ALL_TARGETS] };
    }
    return { role: 'doc', platforms: [...ALL_TARGETS] };
  }
  return { role: test ? 'test' : 'impl', platforms: lang };
}

/** The targets a module implements: the union of its implementation files' platforms, in ALL_TARGETS order. */
export function platformsOf(files: { role: string; platforms: string[] }[]): string[] {
  const have = new Set(files.filter((f) => f.role === 'impl').flatMap((f) => f.platforms));
  return ALL_TARGETS.filter((t) => have.has(t));
}

/** The files of `files` that an app with `targets` gets: spec, client TS/TSX, docs, and impl / tests of those targets. */
export function filesFor<T extends { role: string; platforms: string[] }>(files: T[], targets: string[]): T[] {
  return files.filter(
    (f) => f.role === 'spec' || f.role === 'client' || f.role === 'doc' || f.platforms.some((p) => targets.includes(p)),
  );
}

/** The spec's module name (`Clipboard.native.ts` -> Clipboard), or null. */
export function specName(files: { path: string; role?: string }[]): string | null {
  const spec = files.find((f) => (f.role ?? classify(f.path).role) === 'spec');
  return spec
    ? spec.path
        .split('/')
        .pop()!
        .replace(/\.native\.ts$/, '')
    : null;
}

// ---------------------------------------------------------------- versions

export function parseVersion(v: unknown): [number, number, number] | null {
  const m = VERSION.exec(String(v));
  return m ? (m.slice(1).map(Number) as [number, number, number]) : null;
}

export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) throw new Error(`not a version: ${!x ? a : b} (use major.minor.patch)`);
  for (let k = 0; k < 3; k++) if (x[k]! !== y[k]!) return x[k]! - y[k]!;
  return 0;
}

/** Does `version` satisfy `range`? Ranges: `*`, `x.y.z`, `>=x.y.z`, `^x.y.z` (same major; 0.y: same minor), joined by spaces (all must hold). */
export function satisfies(version: string, range: string | null | undefined): boolean {
  // Registry module versions and ranges are stable, but the running CLI can be an npm prerelease.
  const prerelease = /^(\d+\.\d+\.\d+)-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*$/.exec(String(version));
  const base = prerelease?.[1] ?? version;
  return String(range ?? '*')
    .trim()
    .split(/\s+/)
    .every((part) => {
      if (part === '*' || part === '') return true;
      const m = /^(>=|\^|=)?(\d+\.\d+\.\d+)$/.exec(part);
      if (!m) throw new Error(`unsupported version range "${part}" (use *, x.y.z, >=x.y.z or ^x.y.z)`);
      const c = compareVersions(base, m[2]!) || (prerelease ? -1 : 0);
      if (m[1] === '>=') return c >= 0;
      if (m[1] === '^') {
        const [vm, vn] = parseVersion(base)!;
        const [rm, rn] = parseVersion(m[2]!)!;
        return c >= 0 && vm === rm && (rm !== 0 || vn === rn);
      }
      return c === 0;
    });
}

// ---------------------------------------------------------------- building a registry

function walk(dir: string, base = dir): string[] {
  return readdirSync(dir)
    .sort()
    .flatMap((entry) => {
      const p = join(dir, entry);
      return statSync(p).isDirectory() ? walk(p, base) : [relative(base, p).split(sep).join('/')];
    });
}

/** One module's metadata (`module.json` in its source folder), checked. */
export function readModuleMeta(dir: string, name: string): ModuleMeta {
  const file = join(dir, 'module.json');
  if (!existsSync(file)) throw new Error(`${file} is missing (name, version, description)`);
  let meta: any;
  try {
    meta = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`${file}: ${(e as Error).message}`);
  }
  const where = `registry/modules/${name}/module.json`;
  if (meta.name !== name) throw new Error(`${where}: "name" must be "${name}" (the folder name)`);
  if (!parseVersion(meta.version))
    throw new Error(`${where}: "version" must be major.minor.patch, not ${JSON.stringify(meta.version)}`);
  if (typeof meta.description !== 'string' || !meta.description) throw new Error(`${where}: "description" is required`);
  for (const d of meta.dependencies ?? [])
    if (!NAME.test(d)) throw new Error(`${where}: dependency ${JSON.stringify(d)} is not a module name`);
  if (meta.kind !== undefined && meta.kind !== 'module' && meta.kind !== 'view')
    throw new Error(`${where}: "kind" must be "module" or "view", not ${JSON.stringify(meta.kind)}`);
  if (meta.bake !== undefined && meta.oct !== undefined)
    throw new Error(`${where}: use only the bake version range; remove the legacy oct key`); // bake-legacy-name
  satisfies('0.0.0', meta.bake ?? meta.oct);
  const unknown = Object.keys(meta).filter(
    (k) =>
      ![
        '$schema',
        'name',
        'version',
        'description',
        'kind',
        'bake',
        /* bake-legacy-name */ 'oct',
        'dependencies',
      ].includes(k),
  );
  if (unknown.length)
    throw new Error(
      `${where}: unknown key ${unknown.join(', ')} (name, version, description, kind, bake, dependencies)`,
    );
  return meta;
}

/** The item (one version of a module, with its files' text) from its source folder. */
export function moduleItem(
  dir: string,
  name: string,
  meta: ModuleMeta = readModuleMeta(dir, name),
  format = REGISTRY_FORMAT,
): RegistryItem {
  const kind: RegistryKind = meta.kind ?? 'module';
  const files: RegistryItemFile[] = walk(dir)
    .filter((p) => p !== 'module.json')
    .map((path) => {
      const content = normalize(readFileSync(join(dir, path), 'utf8'));
      return { path, ...classify(path, kind), sha256: sha256(content), content };
    });
  if (kind === 'view') desktopViewPlatforms(files, (f) => f.content);
  const specs = files.filter((f) => f.role === 'spec');
  if (specs.length !== 1)
    throw new Error(`registry/modules/${name}: needs exactly one <Name>.native.ts spec, has ${specs.length}`);
  if (!/^[A-Z][A-Za-z0-9]*$/.test(specName(files)!))
    throw new Error(
      `registry/modules/${name}/${specs[0]!.path}: the spec's name is UpperCamelCase (Clipboard.native.ts)`,
    );
  if (kind === 'view') {
    readViewSpec(specs[0]!.content, `registry/modules/${name}/${specs[0]!.path}`);
  }
  // Its native dependencies (<Name>.native.json), as an app reads them; text only, so binaries
  // are published elsewhere and declared by URL.
  try {
    readNativeDeps(dir, join(dir, specs[0]!.path), { registry: true });
  } catch (e) {
    if (!(e instanceof NativeDepsError)) throw e;
    throw new Error(e.findings.map((f) => `registry/modules/${name}/${f.file}:${f.line}: ${f.message}`).join('\n'));
  }
  return {
    format,
    name,
    module: specName(files)!,
    ...(kind === 'view' ? { kind } : {}),
    version: meta.version,
    description: meta.description,
    [format === 1 ? 'oct' : 'bake']: meta.bake ?? meta.oct ?? '*', // bake-legacy-name
    dependencies: [...(meta.dependencies ?? [])].sort(),
    platforms: platformsOf(files),
    files,
  } as RegistryItem;
}

/** The item as published: canonical JSON (keys in a fixed order, two-space indent, final newline). */
export const itemText = (item: RegistryItem): string => JSON.stringify(item, null, 2) + '\n';

/** The index entry of an item: everything but the files' text, and the item's own hash. */
function indexEntry(item: RegistryItem, text: string): RegistryIndexVersion {
  return {
    module: item.module,
    ...(item.kind === 'view' ? { kind: 'view' as const } : {}),
    description: item.description,
    bake: item.bake ?? item.oct,
    dependencies: item.dependencies,
    platforms: item.platforms,
    files: item.files.map(({ content, ...f }) => f),
    sha256: sha256(text),
  };
}

/**
 * Builds a registry from `<dir>/modules/<name>/` into the served directory `<dir>/r/`:
 * `r/index.json` and `r/<name>/<version>.json`. Versions published before stay (their items are kept and
 * listed); a source whose version is already published with other content is an error (bump the
 * version). `check`: write nothing, return the stale files instead. Returns { written, stale, modules }.
 */
export function buildRegistry(
  dir: string,
  { check = false, name = OFFICIAL }: { check?: boolean; name?: string } = {},
): { written: string[]; stale: string[]; modules: string[] } {
  const src = join(dir, 'modules');
  const written: string[] = [];
  const stale: string[] = [];
  const index: RegistryIndex = {
    $comment:
      'Generated by `bake registry build` from modules/<name>/. Do not edit; a published version never changes (bump module.json "version").',
    format: REGISTRY_FORMAT,
    name,
    modules: {},
  };
  const put = (file: string, text: string): void => {
    const same = existsSync(file) && normalize(readFileSync(file, 'utf8')) === text;
    if (same) return;
    if (check) {
      stale.push(file);
      return;
    }
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    written.push(file);
  };
  const names = existsSync(src)
    ? readdirSync(src)
        .filter((n) => statSync(join(src, n)).isDirectory())
        .sort()
    : [];
  for (const n of names) {
    if (!NAME.test(n)) throw new Error(`registry/modules/${n}: module names are lowercase letters, digits and dashes`);
    const moduleDir = join(src, n);
    const meta = readModuleMeta(moduleDir, n);
    const itemFile = join(dir, 'r', n, `${meta.version}.json`);
    const previous = existsSync(itemFile) ? normalize(readFileSync(itemFile, 'utf8')) : undefined;
    const item = moduleItem(moduleDir, n, meta, previous && JSON.parse(previous).format === 1 ? 1 : REGISTRY_FORMAT);
    const text = itemText(item);
    if (previous !== undefined && previous !== text) {
      throw new Error(
        `registry/modules/${n} changed, but version ${item.version} is already published (r/${n}/${item.version}.json): bump "version" in module.json`,
      );
    }
    put(itemFile, text);
    // Every published version of the module (the new one included), oldest first.
    const versions: Record<string, RegistryIndexVersion> = {};
    const published =
      existsSync(join(dir, 'r', n)) && statSync(join(dir, 'r', n)).isDirectory()
        ? readdirSync(join(dir, 'r', n))
            .filter((f) => f.endsWith('.json'))
            .map((f) => f.slice(0, -5))
        : [];
    for (const v of [...new Set([...published, item.version])].filter(parseVersion).sort(compareVersions)) {
      const t = v === item.version ? text : normalize(readFileSync(join(dir, 'r', n, `${v}.json`), 'utf8'));
      versions[v] = indexEntry(JSON.parse(t), t);
    }
    const latest = Object.keys(versions).sort(compareVersions).at(-1)!;
    if (latest !== item.version)
      throw new Error(`registry/modules/${n}: version ${item.version} is older than the published ${latest}`);
    index.modules[n] = { latest, description: item.description, versions };
  }
  for (const n of names)
    for (const d of index.modules[n]!.versions[index.modules[n]!.latest]!.dependencies) {
      if (!index.modules[d])
        throw new Error(`registry/modules/${n}: depends on ${d}, which the registry does not have`);
    }
  put(join(dir, 'r', 'index.json'), JSON.stringify(index, null, 2) + '\n');
  return { written, stale, modules: names };
}

// ---------------------------------------------------------------- reading a registry

/** Checks an index (parsed index.json); throws naming the first problem. */
export function parseIndex(index: any, where = 'index.json'): RegistryIndex {
  if (!index || typeof index !== 'object' || Array.isArray(index))
    throw new Error(`${where}: not a registry index (an object)`);
  if (index.format !== 1 && index.format !== REGISTRY_FORMAT)
    throw new Error(
      `${where}: registry format ${JSON.stringify(index.format)}; bake reads formats 1 and ${REGISTRY_FORMAT} (update @bake-native/core, or use a registry built for it)`,
    );
  if (!index.modules || typeof index.modules !== 'object') throw new Error(`${where}: "modules" is missing`);
  for (const [name, m] of Object.entries<any>(index.modules)) {
    if (!NAME.test(name))
      throw new Error(`${where}: module name ${JSON.stringify(name)} is not lowercase letters, digits and dashes`);
    if (!m?.versions || !m.versions[m.latest])
      throw new Error(`${where}: ${name}: "latest" (${m?.latest}) is not one of its versions`);
    for (const [v, e] of Object.entries<any>(m.versions)) {
      if (!parseVersion(v)) throw new Error(`${where}: ${name}@${v}: not a version`);
      if (!/^[0-9a-f]{64}$/.test(e?.sha256 ?? '')) throw new Error(`${where}: ${name}@${v}: "sha256" is missing`);
      if (
        !Array.isArray(e.files) ||
        !e.files.every((f: any) => typeof f.path === 'string' && /^[0-9a-f]{64}$/.test(f.sha256 ?? ''))
      )
        throw new Error(`${where}: ${name}@${v}: "files" needs a path and sha256 for each file`);
      for (const f of e.files) safePath(f.path, `${where}: ${name}@${v}`);
    }
  }
  return index;
}

/** A file path inside a module folder: relative, forward slashes, no `..`. */
function safePath(path: string, where: string): string {
  if (
    !path ||
    path.startsWith('/') ||
    /^[A-Za-z]:/.test(path) ||
    path.includes('\\') ||
    path.split('/').some((s) => s === '..' || s === '' || s === '.')
  ) {
    throw new Error(`${where}: file path ${JSON.stringify(path)} is not a plain relative path`);
  }
  return path;
}

/** The base URL of a registry location: an http(s) or file URL, or a directory. */
export function registryBase(location: string, cwd = process.cwd()): string {
  if (/^(https?|file):\/\//.test(location)) return location.replace(/\/+$/, '');
  return pathToFileURL(resolve(cwd, location)).href.replace(/\/+$/, '');
}

/** `${NAME}` in registry headers, from the environment; a missing variable is an error that names it. */
export function expandHeaders(
  headers: Record<string, string> = {},
  env: Record<string, string | undefined> = process.env,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [
      k,
      String(v).replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, name: string) => {
        const val = env[name];
        if (val === undefined)
          throw new Error(`registry header ${k} needs the environment variable ${name}, which is not set`);
        return val;
      }),
    ]),
  );
}

async function fetchText(url: string, headers: Record<string, string> = {}): Promise<string> {
  if (url.startsWith('file:')) {
    const file = fileURLToPath(url);
    if (!existsSync(file)) throw new Error(`${file} does not exist`);
    return readFileSync(file, 'utf8');
  }
  const res = await fetch(url, { headers: { accept: 'application/json', ...headers } });
  if (!res.ok)
    throw new Error(
      `GET ${url}: HTTP ${res.status}${res.status === 401 || res.status === 403 ? ' (a private registry: set its headers in bake.config.ts registries)' : ''}`,
    );
  return res.text();
}

/**
 * A registry at `location` (see registryBase): { base, index, item(name, version) }. `item`
 * checks the item against the index (its hash, and each file's) before returning it.
 */
export async function openRegistry(
  location: RegistryLocation,
  { cwd, label }: { cwd?: string; label?: string } = {},
): Promise<OpenedRegistry> {
  // { url, headers } (bake.config.ts registries) or a URL / directory.
  const headers = typeof location === 'object' && location ? expandHeaders(location.headers) : {};
  const locationUrl = typeof location === 'string' ? location : location.url;
  const base = registryBase(locationUrl, cwd);
  const where = label ?? base;
  let text: string;
  try {
    text = await fetchText(`${base}/index.json`, headers);
  } catch (e) {
    throw new Error(`registry ${where}: cannot read index.json: ${(e as Error).message}`);
  }
  let index: RegistryIndex;
  try {
    index = JSON.parse(text);
  } catch (e) {
    throw new Error(`registry ${where}: index.json is not JSON: ${(e as Error).message}`);
  }
  parseIndex(index, `registry ${where}: index.json`);
  const items = new Map<string, RegistryItem & { sha256: string }>();
  const reg: OpenedRegistry = {
    base,
    label: where,
    index,
    /** The index entry of name@version (latest when version is undefined); throws when it has none. */
    entry(name: string, version?: string): OpenRegistryEntry {
      const m = index.modules[name];
      if (!m)
        throw new Error(
          `registry ${where} has no module "${name}" (it has: ${Object.keys(index.modules).join(', ') || 'none'})`,
        );
      const v = version ?? m.latest;
      const e = m.versions[v];
      if (!e)
        throw new Error(
          `registry ${where}: ${name} has no version ${v} (it has: ${Object.keys(m.versions).join(', ')})`,
        );
      return { name, version: v, latest: m.latest, ...e };
    },
    async item(name: string, version?: string): Promise<RegistryItem & { sha256: string }> {
      const e = this.entry(name, version);
      const key = `${name}@${e.version}`;
      if (items.has(key)) return items.get(key)!;
      const url = `${base}/${name}/${e.version}.json`;
      let t: string;
      try {
        t = await fetchText(url, headers);
      } catch (err) {
        throw new Error(`registry ${where}: cannot read ${name}@${e.version}: ${(err as Error).message}`);
      }
      if (sha256(t) !== e.sha256)
        throw new Error(
          `registry ${where}: ${name}@${e.version} does not match its index hash (the item changed after it was published, or the download is damaged)`,
        );
      const item: any = JSON.parse(t);
      if (item.format !== 1 && item.format !== REGISTRY_FORMAT)
        throw new Error(`registry ${where}: ${key}: unsupported item format ${item.format}`);
      if (item.name !== name || item.version !== e.version)
        throw new Error(`registry ${where}: ${name}/${e.version}.json is ${item.name}@${item.version}`);
      for (const f of item.files) {
        safePath(f.path, `registry ${where}: ${key}`);
        if (sha256(f.content) !== f.sha256)
          throw new Error(`registry ${where}: ${key}: ${f.path} does not match its hash`);
        Object.assign(f, {
          role: f.role ?? classify(f.path).role,
          platforms: f.platforms ?? classify(f.path).platforms,
        });
      }
      item.bake = item.bake ?? item.oct;
      item.sha256 = e.sha256;
      items.set(key, item);
      return item;
    },
  };
  return reg;
}

/** `name`, `name@1.2.0`, `alias/name`, `alias/name@1.2.0` -> { registry, name, version }. */
export function parseRequest(spec: string): { registry: string | null; name: string; version: string | null } {
  const m = /^(?:([a-z][a-z0-9-]*)\/)?([a-z][a-z0-9-]*)(?:@(\d+\.\d+\.\d+))?$/.exec(spec);
  if (!m)
    throw new Error(`"${spec}" is not a module (name, name@1.2.3, registry/name or registry/name@1.2.3; lowercase)`);
  return { registry: m[1] ?? null, name: m[2]!, version: m[3] ?? null };
}

/**
 * The location of a registry alias: `bakenative` is BAKE_REGISTRY, else the checkout's registry/
 * (registry/r) when bake runs from one, else the published registry; others come from bake.config.ts `registries`
 * (a URL or directory, or { url, headers }).
 */
export function registryLocation(
  alias: string | null | undefined,
  { registries = {}, repo }: { registries?: Record<string, RegistryLocation>; repo?: string | null } = {},
): RegistryLocation {
  if (alias === OFFICIAL || alias === /* bake-legacy-name */ 'octapus' || alias == null) {
    const override = registries[OFFICIAL] ?? registries.octapus; // bake-legacy-name
    if (override) return override;
    if (process.env.BAKE_REGISTRY) return process.env.BAKE_REGISTRY;
    if (repo && existsSync(join(repo, 'registry/r/index.json'))) return join(repo, 'registry/r');
    return OFFICIAL_URL;
  }
  if (/^(https?|file):\/\//.test(alias)) return alias;
  const loc = registries[alias];
  if (!loc)
    throw new Error(
      `no registry "${alias}": add it to bake.config.ts (registries: { ${alias}: 'https://…' }) or pass --registry <url>`,
    );
  return loc;
}

// ---------------------------------------------------------------- the app's lock

/** An empty lock. */
export const emptyLock = (): ModulesLock => ({
  $comment:
    'Written by bake add / bake module upgrade: the registry version and file hashes each module in native/ came from. Commit it.',
  format: LOCK_FORMAT,
  modules: {},
});

function lockName(root: string): string {
  if (!existsSync(join(root, LEGACY_LOCK_FILE))) return LOCK_FILE;
  if (existsSync(join(root, LOCK_FILE)))
    throw new Error(
      `Both ${LOCK_FILE} and ${LEGACY_LOCK_FILE} exist: reconcile their module versions and hashes into ${LOCK_FILE}, then remove ${LEGACY_LOCK_FILE}`,
    );
  return LEGACY_LOCK_FILE;
}

/** Read-only commands also read the original filename without modifying the app. */
export function readLock(root: string): ModulesLock {
  const filename = lockName(root);
  const file = join(root, filename);
  if (!existsSync(file)) return emptyLock();
  let lock: any;
  try {
    lock = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`${filename}: not JSON (${(e as Error).message}); restore it from version control`);
  }
  if (lock?.format !== LOCK_FORMAT)
    throw new Error(`${filename}: format ${JSON.stringify(lock?.format)}; this bake reads format ${LOCK_FORMAT}`);
  if (!lock.modules || typeof lock.modules !== 'object') throw new Error(`${filename}: "modules" is missing`);
  for (const [name, m] of Object.entries<any>(lock.modules)) {
    if (!NAME.test(name) || RESERVED.has(name))
      throw new Error(`${filename}: ${JSON.stringify(name)} is not a module name`);
    if (!parseVersion(m?.version)) throw new Error(`${filename}: ${name}: "version" is missing`);
    if (typeof m.registry !== 'string') throw new Error(`${filename}: ${name}: "registry" is missing`);
    if (!m.files || typeof m.files !== 'object') throw new Error(`${filename}: ${name}: "files" is missing`);
    for (const [p, h] of Object.entries<any>(m.files)) {
      safePath(p, `${filename}: ${name}`);
      if (!/^[0-9a-f]{64}$/.test(h)) throw new Error(`${filename}: ${name}: ${p}: not a sha256`);
    }
  }
  return lock;
}

/** Writes the lock: modules sorted by name, files by path. */
export function writeLock(root: string, lock: ModulesLock): void {
  const modules = Object.fromEntries(
    Object.keys(lock.modules)
      .sort()
      .map((n) => {
        const m = lock.modules[n]!;
        return [
          n,
          {
            ...m,
            registry: m.registry === /* bake-legacy-name */ 'octapus' ? OFFICIAL : m.registry,
            files: Object.fromEntries(
              Object.keys(m.files)
                .sort()
                .map((p) => [p, m.files[p]!]),
            ),
          },
        ]; // bake-legacy-name
      }),
  );
  const filename = lockName(root);
  const current = join(root, filename);
  const temp = `${current}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temp, JSON.stringify({ ...lock, ...emptyLock(), modules }, null, 2) + '\n');
    renameSync(temp, current);
    if (filename !== LOCK_FILE) renameSync(current, join(root, LOCK_FILE));
  } finally {
    rmSync(temp, { force: true });
  }
}

/** The lock entry for `item` with the files `copied` (paths). */
export function lockEntry(item: RegistryItem, registry: string, copied: string[]): LockEntry {
  return {
    registry,
    module: item.module,
    ...(item.kind === 'view' ? { kind: 'view' as const } : {}),
    version: item.version,
    sha256: item.sha256,
    files: Object.fromEntries(item.files.filter((f) => copied.includes(f.path)).map((f) => [f.path, f.sha256])),
  };
}

export const moduleDir = (root: string, name: string): string => join(root, MODULES_DIR, name);

// ---------------------------------------------------------------- the app's modules

/**
 * The modules (and registry custom views) in the app's native/ folder: every native/<name>/ with a
 * `<Name>.native.ts` spec, locked or written by the app itself.
 */
export function appModules(root: string): AppModule[] {
  const base = join(root, MODULES_DIR);
  if (!existsSync(base)) return [];
  const out: AppModule[] = [];
  for (const name of readdirSync(base).sort()) {
    const dir = join(base, name);
    if (RESERVED.has(name) || !statSync(dir).isDirectory()) continue;
    const all = walk(dir).map((path) => ({ path, ...classify(path) }));
    const module = specName(all);
    if (!module) continue;
    // The native dependencies' folders and binaries (<Module>.native.json) are not its sources.
    const skip = declaredPaths(dir, module);
    const specEntry = all.find((f) => f.role === 'spec');
    const specText = specEntry ? readFileSync(join(dir, specEntry.path), 'utf8') : '';
    const kind: RegistryKind = /\bextends\s+NativeView\b/.test(specText) ? 'view' : 'module';
    // The linker generates module contracts itself. A view's generated component is client source.
    if (kind === 'module') skip.push('generated');
    const files = all
      .filter((f) => !skip.some((p) => f.path === p || f.path.startsWith(`${p}/`)))
      .map((f) => ({ path: f.path, ...classify(f.path, kind) }));
    if (kind === 'view') desktopViewPlatforms(files, (f) => readFileSync(join(dir, f.path), 'utf8'));
    out.push({ name, module, kind, dir, files, platforms: platformsOf(files) });
  }
  return out;
}

/** The registry custom views (`kind === 'view'`) in the app's `native/` folder. */
export function appViewModules(root: string): AppModule[] {
  return appModules(root).filter((m) => m.kind === 'view');
}

/**
 * Fail closed on the app's modules before a build (`bake build`, `bake check`): { errors, warnings },
 * each a message.
 *
 * Errors: a lock that does not parse; a locked module whose folder or one of whose locked files was
 * deleted; a module file with conflict markers left by `bake upgrade`; a module whose spec name is
 * not the one the lock recorded; two modules with one spec name. Warnings: a locked spec edited in
 * the app (the glue follows the app's spec; `bake diff` shows the change).
 */
export function verifyModules(root: string): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  let lock: ModulesLock;
  try {
    lock = readLock(root);
  } catch (e) {
    return { errors: [(e as Error).message], warnings };
  }
  const filename = lockName(root);
  const present = appModules(root);
  for (const [name, entry] of Object.entries(lock.modules)) {
    const dir = moduleDir(root, name);
    if (!existsSync(dir)) {
      errors.push(
        `${MODULES_DIR}/${name} was deleted, but ${filename} still lists ${name}@${entry.version}: restore it (bake add ${name} --overwrite) or remove the module (bake module remove ${name})`,
      );
      continue;
    }
    const missing = Object.keys(entry.files).filter((p) => !existsSync(join(dir, p)));
    if (missing.length)
      errors.push(
        `${MODULES_DIR}/${name}: ${missing.join(', ')} ${missing.length === 1 ? 'was' : 'were'} deleted, but ${filename} lists ${missing.length === 1 ? 'it' : 'them'} (${name}@${entry.version}): restore with bake add ${name} --overwrite, or remove the module (bake module remove ${name})`,
      );
    const mod = present.find((m) => m.name === name);
    if (!mod) {
      if (!missing.length)
        errors.push(
          `${MODULES_DIR}/${name} has no <Name>.native.ts spec, but ${filename} lists ${name}@${entry.version}`,
        );
      continue;
    }
    if (entry.module && mod.module !== entry.module)
      errors.push(
        `${MODULES_DIR}/${name}: the spec is ${mod.module}.native.ts, but ${name}@${entry.version} is ${entry.module} (renaming a registry module breaks bake module upgrade: keep the name, or remove it from ${filename} to own it as an app module)`,
      );
    for (const f of mod.files.filter((f) => f.role === 'spec')) {
      const locked = entry.files[f.path];
      if (locked && sha256(readFileSync(join(dir, f.path), 'utf8')) !== locked) {
        warnings.push(
          `${MODULES_DIR}/${name}/${f.path} differs from ${name}@${entry.version}: the generated glue follows your spec, so each implementation must match it (bake module diff ${name} shows the change)`,
        );
      }
    }
  }
  for (const m of present) {
    for (const f of m.files) {
      if (f.role === 'doc' && !/\.(md|txt|json|ts|js)$/.test(f.path)) continue;
      const text = readFileSync(join(m.dir, f.path), 'utf8');
      if (hasConflictMarkers(text))
        errors.push(
          `${MODULES_DIR}/${m.name}/${f.path} has merge conflict markers (from bake module upgrade): resolve them, then build again`,
        );
    }
  }
  const byModule = new Map<string, string[]>();
  for (const m of present) byModule.set(m.module, [...(byModule.get(m.module) ?? []), m.name]);
  for (const [module, names] of byModule)
    if (names.length > 1)
      errors.push(
        `${names.map((n) => `${MODULES_DIR}/${n}`).join(' and ')} both declare ${module}: one native module per name`,
      );
  return { errors, warnings };
}
