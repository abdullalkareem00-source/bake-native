#!/usr/bin/env node
// The RegisterNatives table of the runtime AAR's libbakenative.so (bake-host-android `runtime-aar`):
// every `Java_*` function the core defines, paired with the Kotlin `external fun` it implements
// and that method's JNI descriptor. The single library exports only JNI_OnLoad, so the VM cannot
// find `Java_*` symbols by name: JNI_OnLoad registers each of them on its class instead.
//
//   node tools/build-android-aar/natives.ts          writes native/rust/crates/bake-host-android/src/natives.rs
//   node tools/build-android-aar/natives.ts --check  fails when that file is stale (pnpm check)
//
// Fail closed: a Rust `Java_*` function without its Kotlin declaration, a Kotlin type this file
// cannot spell as a descriptor, or an overloaded native is an error, never a silently missing
// entry (RegisterNatives would throw NoSuchMethodError at load time on the device).
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** Rust sources linked into libbakenative.so that define `Java_*` functions. The text runner
 *  (bake-text-android `runner`, its own library) is not part of the host. */
export const RUST = [
  'native/rust/crates/bake-host-android/src',
  'native/rust/schema/generated/rust/host_jni.rs',
  'native/rust/schema/generated/rust/net_jni.rs',
  'native/rust/schema/generated/rust/locale_jni.rs',
  'native/rust/schema/generated/rust/intl_jni.rs',
];
const RUST_SKIP = new Set(['native/rust/crates/bake-host-android/src/natives.rs']);
/** Kotlin sources the runtime AAR ships (the declarations and the types they name). */
export const KOTLIN = [
  'native/android/bakenative/src/main/kotlin',
  'native/android/modules/src/main/kotlin',
  'native/android/controls/src/main/kotlin',
  'native/rust/schema/generated/kotlin',
];
export const OUT = 'native/rust/crates/bake-host-android/src/natives.rs';

const PRIMITIVE = {
  Unit: 'V',
  Boolean: 'Z',
  Byte: 'B',
  Char: 'C',
  Short: 'S',
  Int: 'I',
  Long: 'J',
  Float: 'F',
  Double: 'D',
  BooleanArray: '[Z',
  ByteArray: '[B',
  CharArray: '[C',
  ShortArray: '[S',
  IntArray: '[I',
  LongArray: '[J',
  FloatArray: '[F',
  DoubleArray: '[D',
};
const KOTLIN_CLASS = {
  Any: 'java/lang/Object',
  String: 'java/lang/String',
  CharSequence: 'java/lang/CharSequence',
  Throwable: 'java/lang/Throwable',
  Number: 'java/lang/Number',
  AtomicBoolean: 'java/util/concurrent/atomic/AtomicBoolean',
};

function files(path, ext) {
  const abs = join(root, path);
  if (!statSync(abs, { throwIfNoEntry: false })) return [];
  if (statSync(abs).isFile()) return [path];
  return readdirSync(abs, { recursive: true })
    .map((f) => join(path, f).replaceAll('\\', '/'))
    .filter((f) => f.endsWith(ext))
    .sort();
}

/** The `Java_*` functions a Rust source defines: `extern "system" fn Java_...`. */
export function rustSymbols(text) {
  return [...text.matchAll(/extern\s+"system"\s+fn\s+(Java_[A-Za-z0-9_]+)/g)].map((m) => m[1]);
}

/** `Java_com_bakenative_paint_BakePaint_textFree` -> { cls: 'com/bakenative/paint/BakePaint', method: 'textFree' }
 *  (JNI short names: `_1` is `_`, `_00024` is `$`; long names with `__` signatures are not used). */
export function decodeJniName(symbol) {
  const body = symbol.slice('Java_'.length);
  if (body.includes('__')) throw new Error(`${symbol}: overloaded natives (long JNI names) are not supported`);
  const parts = [];
  let cur = '';
  for (let i = 0; i < body.length; i++) {
    if (body[i] !== '_') {
      cur += body[i];
      continue;
    }
    if (body[i + 1] === '1') {
      cur += '_';
      i++;
      continue;
    }
    if (body.startsWith('00024', i + 1)) {
      cur += '$';
      i += 5;
      continue;
    }
    parts.push(cur);
    cur = '';
  }
  parts.push(cur);
  return { cls: parts.slice(0, -1).join('/'), method: parts.at(-1) };
}

/** Strips comments and string contents (keeps the quotes), so braces and `external` inside them
 *  do not count. */
function code(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, '')
    .replace(/"(?:\\.|[^"\\\n])*"/g, '""');
}

/** Splits at top-level commas (not inside <>, (), []). */
function splitTop(s) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if ('<(['.includes(ch)) depth++;
    if ('>)]'.includes(ch)) depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

/**
 * One Kotlin file: its package, imports, the classes it declares (JVM names, nested with `$`)
 * and its `external fun`s with the JVM class they belong to (a companion's `@JvmStatic` natives
 * belong to the outer class).
 */
export function parseKotlin(text) {
  const src = code(text);
  const pkg = (src.match(/^\s*package\s+([\w.]+)/m)?.[1] ?? '').replaceAll('.', '/');
  const imports = new Map();
  for (const m of src.matchAll(/^\s*import\s+([\w.]+)(?:\s+as\s+(\w+))?/gm)) {
    imports.set(m[2] ?? m[1].split('.').at(-1), m[1].replaceAll('.', '/'));
  }
  const declared = new Map(); // simple name -> JVM name (first wins: top level before nested)
  const natives = [];
  // Scope stack: each `{` pushes the declaration it opens (a class name, 'companion', or null).
  const stack = [];
  let pending = null; // a declaration header seen, waiting for its `{`
  const decl = /\b(?:(companion)\s+object(?:\s+(\w+))?|(?:class|object|interface)\s+(\w+))/y;
  const ext = /\bexternal\s+fun\s+(?:<[^>]*>\s*)?(\w+)\s*\(/y;
  const owner = () => {
    const names = stack.filter((s) => s && s !== 'companion');
    return names.length ? `${pkg ? `${pkg}/` : ''}${names.join('$')}` : null;
  };
  const member = /\b(?:fun|val|var|init|get|set|when|if|else|try|return)\b/y;
  let parens = 0;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') {
      stack.push(pending);
      pending = null;
      continue;
    }
    if (ch === '}') {
      stack.pop();
      continue;
    }
    if (ch === '(') parens++;
    if (ch === ')') parens--;
    // A member or statement at the top of the parentheses ends a body-less header
    // (`class Foo(val x: Int) : Bar()`): the next `{` is not that class's scope.
    member.lastIndex = i;
    if (parens === 0 && (i === 0 || /\W/.test(src[i - 1])) && member.exec(src)) {
      pending = null;
      i = member.lastIndex - 1;
      continue;
    }
    decl.lastIndex = i;
    const d = (i === 0 || /\W/.test(src[i - 1])) && decl.exec(src);
    if (d) {
      if (d[1]) pending = d[2] ? d[2] : 'companion';
      else {
        pending = d[3];
        const names = [...stack.filter((s) => s && s !== 'companion'), d[3]];
        if (!declared.has(d[3])) declared.set(d[3], `${pkg ? `${pkg}/` : ''}${names.join('$')}`);
      }
      i = decl.lastIndex - 1;
      continue;
    }
    ext.lastIndex = i;
    const e = (i === 0 || /\W/.test(src[i - 1])) && ext.exec(src);
    if (e) {
      // The parameter list (balanced parentheses) and the return type up to the end of the line.
      let depth = 1;
      let j = ext.lastIndex;
      for (; j < src.length && depth; j++) {
        if (src[j] === '(') depth++;
        if (src[j] === ')') depth--;
      }
      const params = src.slice(ext.lastIndex, j - 1);
      const ret =
        src
          .slice(j)
          .match(/^\s*(?::\s*([^\n={]+))?/)[1]
          ?.trim() ?? 'Unit';
      natives.push({
        cls: owner(),
        method: e[1],
        params: splitTop(params)
          .map((p) => p.trim())
          .filter(Boolean)
          .map((p) =>
            p
              .replace(/^(?:vararg\s+)?\w+\s*:\s*/, '')
              .replace(/\s*=.*$/, '')
              .trim(),
          ),
        ret,
      });
      i = j - 1;
    }
  }
  return { pkg, imports, declared, natives };
}

/** The JNI descriptor of a Kotlin type in a file (`resolve`: simple class name -> JVM name). */
export function descriptor(type, resolveClass) {
  const t = type.trim().replace(/\?$/, '').trim();
  if (PRIMITIVE[t]) return PRIMITIVE[t];
  const arr = t.match(/^Array<\s*(?:out\s+|in\s+)?(.+)>$/);
  if (arr) {
    const inner = descriptor(arr[1], resolveClass);
    // Array<Int> is Integer[] on the JVM.
    const boxed = {
      Z: 'java/lang/Boolean',
      B: 'java/lang/Byte',
      C: 'java/lang/Character',
      S: 'java/lang/Short',
      I: 'java/lang/Integer',
      J: 'java/lang/Long',
      F: 'java/lang/Float',
      D: 'java/lang/Double',
    };
    return `[${boxed[inner] ? `L${boxed[inner]};` : inner}`;
  }
  if (t.includes('->')) throw new Error(`function type ${type}: declare a fun interface for natives`);
  const base = t.replace(/<.*>$/, '').trim();
  if (KOTLIN_CLASS[base]) return `L${KOTLIN_CLASS[base]};`;
  if (base.includes('.')) {
    const [head, ...rest] = base.split('.');
    const outer = resolveClass(head);
    if (outer) return `L${outer}${rest.map((r) => `$${r}`).join('')};`;
    return `L${base.replaceAll('.', '/')};`;
  }
  const cls = resolveClass(base);
  if (!cls) throw new Error(`cannot resolve Kotlin type ${type}`);
  return `L${cls};`;
}

/** Builds the table: [{ cls, methods: [{ method, sig, symbol }] }], sorted. */
export function table({ rust, kotlin, cfgs }: { rust: any; kotlin: any; cfgs?: any }) {
  const parsed = kotlin.map(({ path, text }) => ({ path, ...parseKotlin(text) }));
  const byPackage = new Map(); // package -> simple name -> JVM name (top-level declarations)
  for (const f of parsed) {
    const names = byPackage.get(f.pkg) ?? new Map();
    for (const [simple, jvm] of f.declared) if (!names.has(simple) || !jvm.includes('$')) names.set(simple, jvm);
    byPackage.set(f.pkg, names);
  }
  const natives = new Map(); // `${cls}.${method}` -> { file, native }
  for (const f of parsed) {
    for (const n of f.natives) {
      if (!n.cls) continue;
      const key = `${n.cls}.${n.method}`;
      if (natives.has(key))
        throw new Error(`${f.path}: ${n.method} is declared twice on ${n.cls} (overloaded natives are not supported)`);
      natives.set(key, { file: f, native: n });
    }
  }
  const classes = new Map();
  const seen = new Set();
  for (const { path, text } of rust) {
    for (const symbol of rustSymbols(text)) {
      if (seen.has(symbol)) throw new Error(`${path}: ${symbol} is defined twice`);
      seen.add(symbol);
      const { cls, method } = decodeJniName(symbol);
      const found = natives.get(`${cls}.${method}`);
      // No Kotlin declaration: the AAR's library could never register it. Declare it (an
      // `external fun` nothing calls yet is fine) or remove the export.
      if (!found)
        throw new Error(`${path}: ${symbol} has no Kotlin \`external fun ${method}\` on ${cls.replaceAll('/', '.')}`);
      natives.delete(`${cls}.${method}`);
      const { file, native } = found;
      const resolveClass = (simple) =>
        file.declared.get(simple) ??
        file.imports.get(simple) ??
        byPackage.get(file.pkg)?.get(simple) ??
        (/^[A-Z]/.test(simple) && file.pkg ? `${file.pkg}/${simple}` : null);
      let sig;
      try {
        sig = `(${native.params.map((p) => descriptor(p, resolveClass)).join('')})${descriptor(native.ret, resolveClass)}`;
      } catch (e) {
        throw new Error(`${file.path}: ${method}: ${e.message}`);
      }
      const list = classes.get(cls) ?? [];
      list.push({ method, sig, symbol, cfg: cfgs?.(path) ?? null });
      classes.set(cls, list);
    }
  }
  // A Kotlin native the core does not define would throw UnsatisfiedLinkError on its first call:
  // only the natives another library registers (the app's native-view library) may be left.
  const missing = [...natives.keys()].filter((k) => !ELSEWHERE.has(k.slice(0, k.lastIndexOf('.'))));
  if (missing.length) throw new Error(`Kotlin natives without a Java_* function in the core: ${missing.join(', ')}`);
  const out = [...classes.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([cls, methods]) => ({ cls, methods: methods.sort((a, b) => (a.method < b.method ? -1 : 1)) }));
  return out;
}

/** Classes whose natives another library registers: the app's native-view library
 *  (libbakeapp-views.so, kolibri, BakeNativeViewsAndroid.h). */
export const ELSEWHERE = new Set(['com/bakenative/views/NativeViews', 'com/bakenative/views/NativePromise']);

/** The generated Rust module. */
export function emit(classes) {
  const symbols = classes.flatMap((c) => c.methods.map((m) => m.symbol));
  const lines = [
    '// Generated by tools/build-android-aar/natives.ts from the Kotlin `external fun` declarations and',
    '// the `Java_*` functions of libbakenative.so. Do not edit: run `node tools/build-android-aar/natives.ts`.',
    '//',
    "// The RegisterNatives table of the runtime AAR's single library (feature `runtime-aar`): it exports",
    '// only JNI_OnLoad, which registers every native method below on its class.',
    '',
    'use std::ffi::CStr;',
    '',
    '/// One class: its JVM name and its native methods (name, descriptor, function).',
    '#[allow(dead_code)]',
    'pub(crate) struct Class {',
    "    pub name: &'static CStr,",
    "    pub methods: &'static [(&'static CStr, &'static CStr, unsafe extern \"system\" fn())],",
    '}',
    '',
    '// Defined with #[no_mangle] across the host crates; declared here only for their addresses.',
    'unsafe extern "system" {',
    ...classes.flatMap((c) =>
      c.methods.map(
        (m) =>
          `${
            m.cfg
              ? `    #[cfg(${m.cfg})]
`
              : ''
          }    fn ${m.symbol}();`,
      ),
    ),
    '}',
    '',
    'pub(crate) static CLASSES: &[Class] = &[',
    ...classes.flatMap((c) => [
      ...(c.methods.every((m) => m.cfg && m.cfg === c.methods[0].cfg) ? [`    #[cfg(${c.methods[0].cfg})]`] : []),
      `    Class {`,
      `        name: c"${c.cls}",`,
      `        methods: &[`,
      ...c.methods.map(
        (m) =>
          `${
            m.cfg && !c.methods.every((x) => x.cfg === m.cfg)
              ? `            #[cfg(${m.cfg})]
`
              : ''
          }            (c"${m.method}", c"${m.sig}", ${m.symbol}),`,
      ),
      `        ],`,
      `    },`,
    ]),
    '];',
    '',
  ];
  return lines.join('\n');
}

/** `#[cfg(...)] pub mod name;` in a crate's lib.rs: the cfg of src/name.rs (perf: debug cores only). */
export function moduleCfgs(libPath, text) {
  const dir = libPath.slice(0, libPath.lastIndexOf('/'));
  const out = new Map();
  let cfg = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const attr = line.match(/^#\[cfg\((.+)\)\]$/);
    if (attr) {
      cfg = attr[1];
      continue;
    }
    if (line.startsWith('///') || line.startsWith('#[')) continue;
    const mod = line.match(/^(?:pub(?:\([^)]*\))?\s+)?mod\s+(\w+)\s*;/);
    if (mod && cfg) out.set(`${dir}/${mod[1]}.rs`, cfg);
    cfg = null;
  }
  return out;
}

export function generate() {
  const cfgMap = new Map();
  for (const lib of ['native/rust/crates/bake-host-android/src/lib.rs']) {
    for (const [k, v] of moduleCfgs(lib, readFileSync(join(root, lib), 'utf8'))) cfgMap.set(k, v);
  }
  const rust = RUST.flatMap((p) => files(p, '.rs'))
    .filter((p) => !RUST_SKIP.has(p))
    .map((path) => ({ path, text: readFileSync(join(root, path), 'utf8') }));
  const kotlin = KOTLIN.flatMap((p) => files(p, '.kt')).map((path) => ({
    path,
    text: readFileSync(join(root, path), 'utf8'),
  }));
  return emit(table({ rust, kotlin, cfgs: (path) => cfgMap.get(path) }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = generate();
  const out = join(root, OUT);
  if (process.argv.includes('--check')) {
    let current = '';
    try {
      current = readFileSync(out, 'utf8');
    } catch {}
    if (current !== text) {
      console.error(`${relative(process.cwd(), out)} is stale: run node tools/build-android-aar/natives.ts`);
      process.exit(1);
    }
    console.log(`${OUT} is current`);
  } else {
    writeFileSync(out, text);
    console.log(`wrote ${OUT}`);
  }
}
