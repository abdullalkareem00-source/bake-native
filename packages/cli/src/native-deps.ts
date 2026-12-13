// Native dependencies of an app module or an app native view (docs/design/bake-add.md, "Native
// dependencies"): `<Name>.native.json` next to the spec (`native/<name>/<Name>.native.ts`,
// `native/views/<Name>.native.ts`). It travels with the module like its other files (bake add
// copies it, the lock hashes it, bake diff / upgrade merge it). Wired only into the generated units
// of the targets whose bundles use the module: the BakeNativeAppModules Swift package, the
// :bakenative-app-modules Gradle module and the bakenative-app-modules crate.
//
//   {
//     "apple":   { "packages": [{ "url", "exact" | "from", "products", "license" }],
//                  "binaryTargets": [{ "name", "path" | ("url", "checksum"), "license" }],
//                  "frameworks": ["AVFoundation"] },
//     "android": { "maven": [{ "coordinate": "group:artifact:version[:classifier][@type]", "license" }],
//                  "jniLibs": { "name", "path", "license" }, "sources": ["generated/kotlin"] },
//     "windows": { "crates": { "<crate>": { "version" | "path", "features"?, "license" } } }
//   }
//
// Every third-party dependency names its SPDX `license` (and may give `licenseFile`, its text):
// the build lists it in the bundle's THIRD_PARTY_NOTICES. Versions are exact (Maven, crates) or a
// SwiftPM `exact` / `from` (pinned by the resolving package's Package.resolved). Remote binary
// targets carry their checksum. Errors are fail-closed `native-deps` findings with the file, the
// line of the key and a supported alternative.
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';

export const DEPS_RULE = 'native-deps';
const FAMILIES = ['apple', 'android', 'windows'];
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/;
/** A Maven version without ranges or dynamic parts (`1.+`, `[1,2)`, `latest.release`). */
const MAVEN_VERSION = /^[0-9][0-9A-Za-z._-]*$/;
/** A Gradle dependency notation: group:artifact:version, an optional :classifier and @type (`@aar`). */
const MAVEN = /^([^:@\s]+):([^:@\s]+):([^:@\s]+)(?::([^:@\s]+))?(?:@([A-Za-z0-9_-]+))?$/;
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const CRATE = /^[A-Za-z0-9_-]+$/;
/** An SPDX license expression: ids, LicenseRef-*, WITH / AND / OR and parentheses. */
const SPDX = /^[A-Za-z0-9.+()\- ]+$/;

export interface NativeDepFinding {
  file: string;
  line: number;
  message: string;
}

export interface NativeDepLocation {
  file: string;
  line: number;
}

export interface ApplePackage {
  url: string;
  exact?: string;
  from?: string;
  products: string[];
  identity: string;
  name: string;
  version: string;
  license: string;
  licenseText: string;
  at?: NativeDepLocation;
}

export interface AppleBinaryTarget {
  name: string;
  path: string | null;
  url?: string;
  checksum?: string;
  version: string | null;
  license: string;
  licenseText: string;
  at?: NativeDepLocation;
}

export interface AndroidMaven {
  coordinate: string;
  group: string;
  artifact: string;
  classifier: string | null;
  type: string | null;
  key: string;
  name: string;
  version: string;
  license: string;
  licenseText: string;
  at?: NativeDepLocation;
}

export interface AndroidJniLibs {
  name: string;
  path: string | null;
  version: string | null;
  license: string;
  licenseText: string;
  at?: NativeDepLocation;
}

export interface WindowsCrate {
  name: string;
  version: string | null;
  path: string | null;
  features: string[];
  defaultFeatures?: boolean;
  license: string;
  licenseText: string;
  at?: NativeDepLocation;
}

export interface NativeDeps {
  file: string;
  dir: string;
  apple: {
    packages: ApplePackage[];
    binaryTargets: AppleBinaryTarget[];
    frameworks: string[];
  };
  android: {
    maven: AndroidMaven[];
    jniLibs: AndroidJniLibs | null;
    sources: string[];
  };
  windows: {
    crates: WindowsCrate[];
  };
}

export interface MergedAppleDeps {
  packages: ApplePackage[];
  binaryTargets: AppleBinaryTarget[];
  frameworks: string[];
}

export interface MergedAndroidDeps {
  maven: AndroidMaven[];
  jniLibs: AndroidJniLibs[];
  sources: string[];
}

export interface MergedWindowsDeps {
  crates: WindowsCrate[];
}

export interface NativeDepLibrary {
  name: string;
  version: string | null;
  license: string;
  text: string;
  url: string;
  kind: string;
  at?: NativeDepLocation;
}

export class NativeDepsError extends Error {
  code: string;
  findings: NativeDepFinding[];

  constructor(findings: NativeDepFinding[]) {
    super(findings.map((f) => `${f.file}:${f.line}: ${f.message}`).join('\n'));
    this.code = DEPS_RULE;
    this.findings = findings;
  }
}

/** The manifest of the spec `<dir>/<Name>.native.ts`: `<dir>/<Name>.native.json`. */
export const depsFile = (specFile: string): string => specFile.replace(/\.native\.ts$/, '.native.json');

/**
 * Reads and checks the native dependencies next to `specFile` (absolute), or null when there is
 * no `<Name>.native.json`. Paths resolve from its folder and must stay in the app (`root`).
 * `registry`: a registry item holds text only, so local binaries (binary targets, jniLibs) and
 * path crates are refused. `family` (apple, android, windows): only that family's paths must
 * exist (another family's may be a build output of another machine); all are checked otherwise.
 * Throws a NativeDepsError listing every problem.
 */
export function readNativeDeps(
  root: string,
  specFile: string,
  { registry = false, family = null }: { registry?: boolean; family?: string | null } = {},
): NativeDeps | null {
  const file = depsFile(specFile);
  if (!existsSync(file)) return null;
  const rel = relative(root, file).replaceAll('\\', '/');
  const text = readFileSync(file, 'utf8');
  const findings: NativeDepFinding[] = [];
  // The line of a key's first occurrence after `after` (JSON has no positions of its own).
  const lineOf = (key: string | null | undefined, after = 0): number => {
    const at = key ? text.indexOf(`"${key}"`, after) : -1;
    return at < 0 ? 1 : text.slice(0, at).split('\n').length;
  };
  const fail = (key: string | null | undefined, message: string, after?: number): number =>
    findings.push({ file: rel, line: lineOf(key, after), message: `${message} (${DEPS_RULE})` });
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new NativeDepsError([
      {
        file: rel,
        line: 1,
        message: `not valid JSON: ${(e as Error).message}. Instead: an object with apple, android and windows (${DEPS_RULE})`,
      },
    ]);
  }
  const dir = dirname(file);
  const out: NativeDeps = {
    file: rel,
    dir,
    apple: { packages: [], binaryTargets: [], frameworks: [] },
    android: { maven: [], jniLibs: null, sources: [] },
    windows: { crates: [] },
  };
  if (!isObject(raw)) {
    fail(null, 'must be an object with apple, android and windows');
    throw new NativeDepsError(findings);
  }
  unknownKeys(raw, FAMILIES, '', fail);

  const str = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
  // The family whose block is being read: its paths must exist when it is the one built.
  let current: string | null = null;
  const local = (): boolean => !family || current === family;
  const license = (o: Record<string, any>, at: string, name: string): string => {
    if (!str(o.license))
      fail(
        at,
        `${name}: "license" is required: the SPDX id of its license, e.g. "MIT", "Apache-2.0" or "LicenseRef-Proprietary" for your own code. The build lists it in THIRD_PARTY_NOTICES`,
      );
    else if (!SPDX.test(o.license))
      fail(
        at,
        `${name}: "license" ${JSON.stringify(o.license)} is not an SPDX expression ("MIT", "Apache-2.0 OR MIT")`,
      );
    if (o.licenseFile !== undefined) {
      const p = localPath(o.licenseFile, at, `${name}: "licenseFile"`, { kind: 'file' });
      return p && local() ? readFileSync(p, 'utf8') : '';
    }
    return '';
  };
  // A path in the app, relative to the manifest; null after reporting a problem.
  const localPath = (
    p: unknown,
    at: string,
    what: string,
    { kind = 'any', ext }: { kind?: 'any' | 'dir' | 'file'; ext?: string } = {},
  ): string | null => {
    if (!str(p) || isAbsolute(p)) {
      fail(at, `${what} must be a path relative to ${rel}`);
      return null;
    }
    const abs = resolve(dir, p);
    if (relative(resolve(root), abs).startsWith('..')) {
      fail(
        at,
        `${what} ${p} is outside the app; keep native dependencies in the app (for example native/<name>/frameworks/)`,
      );
      return null;
    }
    if (ext && !p.endsWith(ext)) {
      fail(at, `${what} ${p} is not a ${ext}`);
      return null;
    }
    if (!local()) return abs;
    if (!existsSync(abs)) {
      fail(at, `${what} ${p} does not exist`);
      return null;
    }
    const isDir = statSync(abs).isDirectory();
    if ((kind === 'dir' && !isDir) || (kind === 'file' && isDir)) {
      fail(at, `${what} ${p} is not a ${kind === 'dir' ? 'folder' : 'file'}`);
      return null;
    }
    return abs;
  };
  const noRegistry = (at: string, what: string): boolean => {
    if (registry)
      fail(
        at,
        `${what}: a registry item holds text only. Instead: publish the binary and declare it by URL (an SPM package or a binary target with "url" and "checksum", a Maven artifact or a crate version)`,
      );
    return !registry;
  };
  const list = (v: unknown, at: string, what: string): any[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v)) {
      fail(at, `${what} must be a list`);
      return [];
    }
    return v;
  };

  // ---------------------------------------------------------------- apple
  current = 'apple';
  if (raw.apple !== undefined) {
    const a = raw.apple;
    if (!isObject(a)) fail('apple', 'apple must be an object with packages, binaryTargets and frameworks');
    else {
      unknownKeys(
        a,
        ['packages', 'binaryTargets', 'frameworks'],
        'apple.',
        fail,
        'CocoaPods is not supported: use a Swift package or a binary target',
      );
      for (const [i, p] of list(a.packages, 'packages', 'apple.packages').entries()) {
        const name = `apple.packages[${i}]`;
        if (!isObject(p)) {
          fail('packages', `${name} must be an object`);
          continue;
        }
        unknownKeys(p, ['url', 'exact', 'from', 'products', 'license', 'licenseFile'], `${name}.`, fail);
        if (!str(p.url) || !/^(https:\/\/|git@)/.test(p.url))
          fail('url', `${name}: "url" must be the package's https:// or git@ URL`, text.indexOf('"packages"'));
        if ((p.exact === undefined) === (p.from === undefined))
          fail(
            'packages',
            `${name}: give exactly one of "exact" (a version, reproducible by itself) or "from" (the lowest version; Package.resolved pins it)`,
          );
        for (const k of ['exact', 'from'])
          if (p[k] !== undefined && !(typeof p[k] === 'string' && SEMVER.test(p[k])))
            fail(k, `${name}: "${k}" must be a version x.y.z, not ${JSON.stringify(p[k])}`);
        if (!Array.isArray(p.products) || !p.products.length || !p.products.every(str))
          fail('packages', `${name}: "products" lists the package's products the module imports, e.g. ["RevenueCat"]`);
        const identity = packageIdentity(p.url ?? '');
        const texts = license(p, 'packages', name);
        out.apple.packages.push({
          url: p.url,
          exact: p.exact,
          from: p.from,
          products: p.products ?? [],
          identity,
          name: identity,
          version: p.exact ?? p.from,
          license: p.license,
          licenseText: texts,
        });
      }
      for (const [i, b] of list(a.binaryTargets, 'binaryTargets', 'apple.binaryTargets').entries()) {
        const name = `apple.binaryTargets[${i}]`;
        if (!isObject(b)) {
          fail('binaryTargets', `${name} must be an object`);
          continue;
        }
        unknownKeys(b, ['name', 'path', 'url', 'checksum', 'version', 'license', 'licenseFile'], `${name}.`, fail);
        if (!(typeof b.name === 'string' && IDENT.test(b.name)))
          fail(
            'binaryTargets',
            `${name}: "name" is the module the xcframework provides (an identifier, e.g. "CoreClient")`,
          );
        let path = null;
        if ((b.path === undefined) === (b.url === undefined))
          fail('binaryTargets', `${name}: give "path" (a local .xcframework) or "url" with "checksum" (a .zip of it)`);
        else if (b.path !== undefined) {
          if (noRegistry('binaryTargets', name))
            path = localPath(b.path, 'binaryTargets', `${name}: "path"`, { kind: 'dir', ext: '.xcframework' });
        } else {
          if (!(typeof b.url === 'string' && /^https:\/\/.+\.zip$/.test(b.url)))
            fail('binaryTargets', `${name}: "url" must be an https:// URL of a .zip`);
          if (!(typeof b.checksum === 'string' && /^[0-9a-f]{64}$/.test(b.checksum)))
            fail(
              'binaryTargets',
              `${name}: a remote binary target needs its "checksum" (swift package compute-checksum <zip>)`,
            );
        }
        const texts = license(b, 'binaryTargets', name);
        out.apple.binaryTargets.push({
          name: b.name,
          path,
          url: b.url,
          checksum: b.checksum,
          version: b.version ?? null,
          license: b.license,
          licenseText: texts,
        });
      }
      for (const [i, f] of list(a.frameworks, 'frameworks', 'apple.frameworks').entries()) {
        if (!(typeof f === 'string' && IDENT.test(f)))
          fail('frameworks', `apple.frameworks[${i}] must be a system framework name, e.g. "AVFoundation"`);
        else out.apple.frameworks.push(f);
      }
    }
  }

  // ---------------------------------------------------------------- android
  current = 'android';
  if (raw.android !== undefined) {
    const a = raw.android;
    if (!isObject(a)) fail('android', 'android must be an object with maven, jniLibs and sources');
    else {
      unknownKeys(a, ['maven', 'jniLibs', 'sources'], 'android.', fail);
      for (const [i, m] of list(a.maven, 'maven', 'android.maven').entries()) {
        const name = `android.maven[${i}]`;
        if (!isObject(m)) {
          fail('maven', `${name} must be an object { "coordinate": "group:artifact:version", "license" }`);
          continue;
        }
        unknownKeys(m, ['coordinate', 'license', 'licenseFile'], `${name}.`, fail);
        const parts = (typeof m.coordinate === 'string' && MAVEN.exec(m.coordinate)?.slice(1)) || [];
        if (!parts.length)
          fail(
            'coordinate',
            `${name}: "coordinate" is group:artifact:version, with an optional :classifier and @type (net.java.dev.jna:jna:5.17.0@aar)`,
            text.indexOf('"maven"'),
          );
        else if (!MAVEN_VERSION.test(parts[2] ?? '') || /latest|\+/i.test(parts[2] ?? ''))
          fail(
            'coordinate',
            `${name}: ${m.coordinate} is not an exact version. Instead: pin one version (com.example:sdk:1.2.3); ranges, "+" and latest.* change the build without a change to the app`,
            text.indexOf('"maven"'),
          );
        const texts = license(m, 'maven', name);
        // One library per group:artifact[:classifier]; the @type picks its file (an AAR, a JAR).
        const [group = '', artifact = '', version = '', classifier, type] = parts;
        out.android.maven.push({
          coordinate: m.coordinate,
          group,
          artifact,
          classifier: classifier ?? null,
          type: type ?? null,
          key: [group, artifact, classifier].filter(Boolean).join(':'),
          name: artifact,
          version,
          license: m.license,
          licenseText: texts,
        });
      }
      if (a.jniLibs !== undefined) {
        const j = a.jniLibs;
        if (!isObject(j))
          fail(
            'jniLibs',
            'android.jniLibs must be an object { "name", "path", "license" }: path is a folder of <abi>/lib*.so',
          );
        else {
          unknownKeys(j, ['name', 'path', 'version', 'license', 'licenseFile'], 'android.jniLibs.', fail);
          if (!str(j.name))
            fail('jniLibs', 'android.jniLibs: "name" names the native libraries (their THIRD_PARTY_NOTICES entry)');
          const path = noRegistry('jniLibs', 'android.jniLibs')
            ? localPath(j.path, 'jniLibs', 'android.jniLibs: "path"', { kind: 'dir' })
            : null;
          const texts = license(j, 'jniLibs', 'android.jniLibs');
          out.android.jniLibs = {
            name: j.name,
            path,
            version: j.version ?? null,
            license: j.license,
            licenseText: texts,
          };
        }
      }
      for (const [i, s] of list(a.sources, 'sources', 'android.sources').entries()) {
        const p = localPath(s, 'sources', `android.sources[${i}]`, { kind: 'dir' });
        if (p) out.android.sources.push(p);
      }
    }
  }

  // ---------------------------------------------------------------- windows
  current = 'windows';
  if (raw.windows !== undefined) {
    const w = raw.windows;
    if (!isObject(w)) fail('windows', 'windows must be an object with crates');
    else {
      unknownKeys(w, ['crates'], 'windows.', fail);
      const crates = w.crates ?? {};
      if (!isObject(crates))
        fail('crates', 'windows.crates maps a crate name to { "version" | "path", "features"?, "license" }');
      else
        for (const [crate, c] of Object.entries(crates)) {
          const name = `windows.crates.${crate}`;
          if (!CRATE.test(crate)) fail(crate, `${name}: not a crate name`);
          if (!isObject(c)) {
            fail(crate, `${name} must be an object { "version" | "path", "features"?, "license" }`);
            continue;
          }
          unknownKeys(
            c,
            ['version', 'path', 'features', 'defaultFeatures', 'license', 'licenseFile'],
            `${name}.`,
            fail,
          );
          let path = null;
          if ((c.version === undefined) === (c.path === undefined))
            fail(crate, `${name}: give "version" (an exact x.y.z from crates.io) or "path" (a crate in the app)`);
          else if (c.version !== undefined) {
            if (!(typeof c.version === 'string' && SEMVER.test(c.version)))
              fail(
                crate,
                `${name}: "version" must be an exact x.y.z, not ${JSON.stringify(c.version)}; the build pins it (=x.y.z)`,
              );
          } else if (noRegistry(crate, name)) path = localPath(c.path, crate, `${name}: "path"`, { kind: 'dir' });
          if (c.features !== undefined && !(Array.isArray(c.features) && c.features.every(str)))
            fail(crate, `${name}: "features" is a list of feature names`);
          if (c.defaultFeatures !== undefined && typeof c.defaultFeatures !== 'boolean')
            fail(crate, `${name}: "defaultFeatures" is true or false`);
          const texts = license(c, crate, name);
          out.windows.crates.push({
            name: crate,
            version: c.version ?? null,
            path,
            features: c.features ?? [],
            defaultFeatures: c.defaultFeatures,
            license: c.license,
            licenseText: texts,
          });
        }
    }
  }
  if (findings.length) throw new NativeDepsError(findings);
  // Where each library is declared, for the findings of later checks (bake package).
  const at = (needle: string): NativeDepLocation => ({ file: rel, line: lineOf(needle) });
  for (const p of out.apple.packages) p.at = at(p.url);
  for (const b of out.apple.binaryTargets) b.at = at(b.name);
  for (const m of out.android.maven) m.at = at(m.coordinate);
  if (out.android.jniLibs) out.android.jniLibs.at = at('jniLibs');
  for (const c of out.windows.crates) c.at = at(c.name);
  return out;
}

/**
 * The local paths `<dir>/<module>.native.json` declares (binary targets, jniLibs, Kotlin source
 * folders, path crates), relative to `dir` with forward slashes: they are dependencies, not the
 * module's implementation files, so its file list leaves them out. Lenient: a manifest that does
 * not read gives [] (readNativeDeps reports it).
 */
export function declaredPaths(dir: string, module: string): string[] {
  let raw: any;
  try {
    raw = JSON.parse(readFileSync(join(dir, `${module}.native.json`), 'utf8'));
  } catch {
    return [];
  }
  const paths: unknown[] = [
    ...(Array.isArray(raw?.apple?.binaryTargets) ? raw.apple.binaryTargets.map((b: any) => b?.path) : []),
    raw?.android?.jniLibs?.path,
    ...(Array.isArray(raw?.android?.sources) ? raw.android.sources : []),
    ...(isObject(raw?.windows?.crates) ? Object.values(raw.windows.crates).map((c: any) => c?.path) : []),
  ];
  return paths
    .filter((p): p is string => typeof p === 'string' && Boolean(p.trim()) && !isAbsolute(p))
    .map((p) => relative(dir, resolve(dir, p)).replaceAll('\\', '/'))
    .filter((p) => Boolean(p) && !p.startsWith('..'));
}

const isObject = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v);

function unknownKeys(
  o: Record<string, unknown>,
  allowed: string[],
  prefix: string,
  fail: (key: string | null | undefined, message: string, after?: number) => unknown,
  hint?: string,
): void {
  for (const k of Object.keys(o)) {
    if (k === '$schema' || allowed.includes(k)) continue;
    fail(
      k,
      `unknown key ${prefix}${k} (${allowed.map((a) => prefix + a).join(', ')})${/pod/i.test(k) && hint ? `. ${hint}` : ''}`,
    );
  }
}

/** SwiftPM's identity of a package URL: its last path component without .git, lowercased. */
export function packageIdentity(url: string): string {
  return url
    .replace(/\/+$/, '')
    .split(/[/:]/)
    .pop()!
    .replace(/\.git$/, '')
    .toLowerCase();
}

/**
 * The dependencies of several modules (and views) on one host family as one set, each once.
 * Two that name the same library differently (an SPM package at two versions, a Maven artifact at
 * two versions, a binary target or a crate from two places) are a NativeDepsError at the second.
 * `deps`: readNativeDeps results (nulls skipped).
 */
export function mergeNativeDeps(deps: (NativeDeps | null | undefined)[], family: 'apple'): MergedAppleDeps;
export function mergeNativeDeps(deps: (NativeDeps | null | undefined)[], family: 'android'): MergedAndroidDeps;
export function mergeNativeDeps(deps: (NativeDeps | null | undefined)[], family: 'windows'): MergedWindowsDeps;
export function mergeNativeDeps(deps: (NativeDeps | null | undefined)[], family: string): any;
export function mergeNativeDeps(deps: (NativeDeps | null | undefined)[], family: string): any {
  const findings: NativeDepFinding[] = [];
  const out: any =
    family === 'apple'
      ? { packages: [], binaryTargets: [], frameworks: [] }
      : family === 'android'
        ? { maven: [], jniLibs: [], sources: [] }
        : { crates: [] };
  const seen = new Map<string, { item: any; file: string }>();
  const add = (
    list: string,
    key: string,
    item: any,
    d: NativeDeps,
    same: (a: any, b: any) => boolean,
    what: string,
  ): void => {
    const prev = seen.get(`${list}:${key}`);
    if (!prev) {
      seen.set(`${list}:${key}`, { item, file: d.file });
      out[list].push(item);
      return;
    }
    if (!same(prev.item, item))
      findings.push({
        file: d.file,
        line: 1,
        message: `${what} is declared differently in ${prev.file}. Instead: declare it the same in both, so the host links one copy (${DEPS_RULE})`,
      });
  };
  for (const d of deps.filter((x): x is NativeDeps => Boolean(x))) {
    const f = (d as Record<string, any>)[family];
    if (family === 'apple') {
      for (const p of f.packages as ApplePackage[])
        add(
          'packages',
          p.identity,
          p,
          d,
          (a, b) => a.url === b.url && a.exact === b.exact && a.from === b.from,
          `the Swift package ${p.identity}`,
        );
      // The union of the products a package gives the modules.
      for (const p of f.packages as ApplePackage[]) {
        const have = (out.packages as ApplePackage[]).find((x) => x.identity === p.identity)!;
        for (const pr of p.products) if (!have.products.includes(pr)) have.products = [...have.products, pr];
      }
      for (const b of f.binaryTargets as AppleBinaryTarget[])
        add(
          'binaryTargets',
          b.name,
          b,
          d,
          (a, c) => a.path === c.path && a.url === c.url && a.checksum === c.checksum,
          `the binary target ${b.name}`,
        );
      for (const fw of f.frameworks as string[]) if (!out.frameworks.includes(fw)) out.frameworks.push(fw);
    } else if (family === 'android') {
      for (const m of f.maven as AndroidMaven[])
        add(
          'maven',
          m.key,
          m,
          d,
          (a, b) => a.version === b.version && a.type === b.type,
          `the Maven artifact ${m.key}`,
        );
      if (f.jniLibs)
        add('jniLibs', f.jniLibs.path ?? f.jniLibs.name, f.jniLibs, d, () => true, `the jniLibs ${f.jniLibs.name}`);
      for (const s of f.sources as string[]) if (!out.sources.includes(s)) out.sources.push(s);
    } else {
      for (const c of f.crates as WindowsCrate[])
        add(
          'crates',
          c.name,
          c,
          d,
          (a, b) =>
            a.version === b.version &&
            a.path === b.path &&
            JSON.stringify(a.features) === JSON.stringify(b.features) &&
            a.defaultFeatures === b.defaultFeatures,
          `the crate ${c.name}`,
        );
    }
  }
  if (findings.length) throw new NativeDepsError(findings);
  return out;
}

/**
 * SwiftPM `from` versions are reproducible only through a Package.resolved: the one in the
 * generated package `dir` (src/native-link.ts, `.bake/native/<target>`) must pin every `from`
 * package of the merged dependencies to a version in [from, next major). `label`: how messages
 * name `dir`. Returns NativeDepsError findings ([] when every one is pinned or none uses `from`).
 */
export function unpinnedPackages(dir: string, merged: MergedAppleDeps, label = dir): NativeDepFinding[] {
  const loose = merged.packages.filter((p) => p.from);
  if (!loose.length) return [];
  const file = join(dir, 'Package.resolved');
  const resolve = `run \`swift package resolve --package-path ${label}\` and keep its Package.resolved (bake build in a BakeNative checkout and bake native link write the package), or declare "exact" instead`;
  let pins: { identity: string; version: string | null }[] = [];
  try {
    const raw: any = JSON.parse(readFileSync(file, 'utf8'));
    pins = (raw.pins ?? raw.object?.pins ?? []).map((p: any) => ({
      identity: (p.identity ?? p.package ?? packageIdentity(p.location ?? p.repositoryURL ?? '')).toLowerCase(),
      version: p.state?.version ?? null,
    }));
  } catch {
    return loose.map((p) => ({
      ...p.at!,
      message: `the Swift package ${p.identity} is declared from ${p.from}, and ${label}/Package.resolved does not pin it: ${resolve} (${DEPS_RULE})`,
    }));
  }
  const out: NativeDepFinding[] = [];
  for (const p of loose) {
    const pin = pins.find((x) => x.identity === p.identity);
    const [major] = p.from!.split('.').map(Number);
    if (!pin?.version)
      out.push({
        ...p.at!,
        message: `the Swift package ${p.identity} is declared from ${p.from}, and ${label}/Package.resolved does not pin a version of it: ${resolve} (${DEPS_RULE})`,
      });
    else if (compareVersions(pin.version, p.from!) < 0 || Number(pin.version.split('.')[0]) !== major)
      out.push({
        ...p.at!,
        message: `the Swift package ${p.identity} is declared from ${p.from}, and ${label}/Package.resolved pins ${pin.version}, outside ${p.from} up to the next major version: ${resolve} (${DEPS_RULE})`,
      });
  }
  return out;
}

/** -1, 0 or 1: x.y.z versions by their numbers (pre-release parts sort before the release). */
function compareVersions(a: string, b: string): number {
  const parse = (v: string) => {
    const [core = '', pre] = v.split(/[-+]/, 2);
    return { n: core.split('.').map(Number), pre: v.includes('-') ? (pre ?? null) : null };
  };
  const x = parse(a),
    y = parse(b);
  for (let i = 0; i < 3; i++) if ((x.n[i] ?? 0) !== (y.n[i] ?? 0)) return (x.n[i] ?? 0) < (y.n[i] ?? 0) ? -1 : 1;
  if (x.pre === y.pre) return 0;
  return x.pre === null ? 1 : y.pre === null ? -1 : x.pre < y.pre ? -1 : 1;
}

/** The third-party libraries of merged dependencies (mergeNativeDeps) with their notices data:
 *  [{ name, version, license, text, kind }]. System frameworks and the app's own sources are not. */
export function nativeDepLibraries(merged: any, family: string): NativeDepLibrary[] {
  if (family === 'apple') {
    return [
      ...(merged.packages as ApplePackage[]).map((p) => ({
        name: p.identity,
        version: p.version,
        license: p.license,
        text: p.licenseText,
        url: p.url,
        kind: 'Swift package',
        at: p.at,
      })),
      ...(merged.binaryTargets as AppleBinaryTarget[]).map((b) => ({
        name: b.name,
        version: b.version,
        license: b.license,
        text: b.licenseText,
        url: b.url ?? '',
        kind: 'binary target',
        at: b.at,
      })),
    ];
  }
  if (family === 'android') {
    return [
      ...(merged.maven as AndroidMaven[]).map((m) => ({
        name: `${m.group}:${m.artifact}`,
        version: m.version,
        license: m.license,
        text: m.licenseText,
        url: '',
        kind: 'Maven artifact',
        at: m.at,
      })),
      ...(merged.jniLibs as AndroidJniLibs[]).map((j) => ({
        name: j.name,
        version: j.version,
        license: j.license,
        text: j.licenseText,
        url: '',
        kind: 'jniLibs',
        at: j.at,
      })),
    ];
  }
  return (merged.crates as WindowsCrate[]).map((c) => ({
    name: c.name,
    version: c.version,
    license: c.license,
    text: c.licenseText,
    url: c.version ? `https://crates.io/crates/${c.name}` : '',
    kind: 'crate',
    at: c.at,
  }));
}

/**
 * `bake package`: every third-party native library of the package's modules is declared in
 * package.json "bakenative".package.thirdParty, "shared" (the host links one copy, which the
 * package uses), with a version range its version is in. A library matches the entry of its name
 * (a Swift package's identity, a binary target's or crate's name); a Maven artifact the entry
 * whose android.maven is its group:artifact, or whose name is its artifact. `accepts(range,
 * version)`: src/third-party.ts rangeAccepts. Returns NativeDepsError findings.
 */
export function packageDepIssues(
  libraries: NativeDepLibrary[],
  thirdParty: { name: string; version: string; mode?: string; android?: { maven?: string } }[],
  accepts: (range: string, version: string) => boolean,
): NativeDepFinding[] {
  const out: NativeDepFinding[] = [];
  for (const l of libraries) {
    const maven = l.kind === 'Maven artifact';
    const artifact = maven ? l.name.split(':')[1] : l.name;
    const decl = thirdParty.find((d) =>
      maven ? d.android?.maven === l.name || d.name === artifact : d.name === l.name,
    );
    const add = (message: string): number =>
      out.push({ ...(l.at ?? { file: 'package.json', line: 1 }), message: `${message} (${DEPS_RULE})` });
    const entry = `{ "name": ${JSON.stringify(artifact)}, "version": ${JSON.stringify(l.version ? `>=${l.version}` : '>=0.0.0')}, "mode": "shared"${maven ? `, "android": { "maven": ${JSON.stringify(l.name)}, "packages": [...] }` : ''} }`;
    if (!decl)
      add(
        `the ${l.kind} ${l.name} is not in package.json "bakenative".package.thirdParty: a package links it from the host. Add ${entry}`,
      );
    else if (decl.mode !== 'shared')
      add(
        `the ${l.kind} ${l.name} is thirdParty "${decl.mode}" in package.json: native dependencies of modules are linked "shared" (the host's copy)`,
      );
    else if (l.version && !accepts(decl.version, l.version))
      add(
        `the ${l.kind} ${l.name} is ${l.version}, outside its thirdParty range "${decl.version}" in package.json: widen the range or change the version`,
      );
  }
  return out;
}

/** The notices components (packages/cli/src/notices.ts) of the libraries, each in `where`. */
export function nativeDepComponents(libraries: NativeDepLibrary[], where: string) {
  return libraries.map((l) => ({
    name: l.name,
    version: l.version ?? null,
    license: l.license,
    url: l.url ?? '',
    where: [where],
    texts: l.text ? [{ title: 'license', text: l.text }] : [],
  }));
}

/**
 * `abs` as a generated unit in `from` (a directory, which need not exist yet) references it:
 * relative, forward slashes. Taken between real paths, as SwiftPM and Gradle resolve `..` from
 * the unit's real directory (/var -> /private/var, a home directory on another volume).
 */
export function unitPath(from: string, abs: string): string {
  return (relative(realish(from), realish(abs)) || '.').replaceAll('\\', '/');
}

/** The real path of `p`'s nearest existing ancestor, with the rest of `p` after it. */
function realish(p: string): string {
  const rest: string[] = [];
  let at = resolve(p);
  while (!existsSync(at)) {
    const up = dirname(at);
    if (up === at) return resolve(p);
    rest.unshift(basename(at));
    at = up;
  }
  return join(realpathSync(at), ...rest);
}
