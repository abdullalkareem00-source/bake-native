#!/usr/bin/env node
// The Swift public API of BakeNativeKit (native/uikit/Sources), kept to a reviewed list
// (native/swift-public-api.txt): every `public` / `open` declaration under `native/uikit/Sources`,
// one line each:
//   <Module> <kind> <Owner.path.name(labels:)>[ spi(<group>)]
// A symbol that is public only through `@_spi(...)` is listed with its group, so moving a test
// hook behind SPI is a reviewed change too. Read from the sources (every `#if` branch, on any
// machine, with no build); a member is public API only when every type around it that this module
// declares is public too.
//   node tools/check-swift-api.ts           compare (part of pnpm check, --quick too)
//   node tools/check-swift-api.ts --write   regenerate the list after a reviewed API change
// Exit 1 when the sources' public symbols differ from the list: a new public symbol must be
// meant (an app calls it), else make it internal or `@_spi(Testing)`.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const LIST = 'native/swift-public-api.txt';

/** The library targets of Package.swift (`.target(name:, path:)`, not test, executable or binary). */
export function libraryTargets(manifest) {
  const out = [];
  for (const m of manifest.matchAll(/\.target\(\s*name:\s*"([^"]+)"([^]*?)\)\s*,?\s*(?=\.|\/\/|\])/g)) {
    const path = /path:\s*"([^"]+)"/.exec(m[2])?.[1];
    if (path) out.push({ name: m[1], path });
  }
  return out;
}

/** Swift files under `dir` (symbolic links followed: generated sources are linked in). */
function swiftFiles(dir) {
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  const out = [];
  for (const n of names.sort()) {
    const p = join(dir, n);
    const st = statSync(p, { throwIfNoEntry: false });
    if (!st) continue;
    if (st.isDirectory()) out.push(...swiftFiles(p));
    else if (n.endsWith('.swift')) out.push(p);
  }
  return out;
}

const PUNCT = new Set(['{', '}', '(', ')', '[', ']', '<', '>', ',', ':', ';', '=', '.', '?', '!', '@', '&']);

/**
 * Swift source as tokens: identifiers / keywords (`kind: 'id'`), punctuation, `#if`-family
 * directives (`kind: 'dir'`), operator runs; comments, string literals (with interpolation, raw
 * and multi-line) and numbers are skipped.
 */
export function lex(src) {
  const toks = [];
  let i = 0;
  const n = src.length;
  const isId = (c) => /[A-Za-z0-9_$]/.test(c);
  const skipString = () => {
    // At a `#`* `"` (or `"""`): skip to the matching close, interpolations included.
    let hashes = 0;
    while (src[i] === '#') {
      hashes++;
      i++;
    }
    const multi = src.startsWith('"""', i);
    i += multi ? 3 : 1;
    const close = (multi ? '"""' : '"') + '#'.repeat(hashes);
    const interp = '\\' + '#'.repeat(hashes) + '(';
    while (i < n) {
      if (src.startsWith(interp, i)) {
        i += interp.length;
        let depth = 1;
        while (i < n && depth > 0) {
          const c = src[i];
          if (c === '"' || (c === '#' && /^#+"/.test(src.slice(i, i + 8)))) {
            skipString();
            continue;
          }
          if (c === '(') depth++;
          else if (c === ')') depth--;
          i++;
        }
        continue;
      }
      if (hashes === 0 && src[i] === '\\') {
        i += 2;
        continue;
      }
      if (src.startsWith(close, i)) {
        i += close.length;
        return;
      }
      i++;
    }
  };
  while (i < n) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') {
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (src.startsWith('/*', i)) {
          depth++;
          i += 2;
        } else if (src.startsWith('*/', i)) {
          depth--;
          i += 2;
        } else i++;
      }
      continue;
    }
    if (c === '"' || (c === '#' && /^#+"/.test(src.slice(i, i + 8)))) {
      skipString();
      continue;
    }
    if (c === '#') {
      const m = /^#(if|elseif|else|endif)\b/.exec(src.slice(i, i + 8));
      if (m) {
        toks.push({ kind: 'dir', v: m[1] });
        while (i < n && src[i] !== '\n') i++;
        continue;
      }
      toks.push({ kind: 'p', v: '#' });
      i++;
      continue;
    }
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '`') {
      const j = src.indexOf('`', i + 1);
      toks.push({ kind: 'id', v: src.slice(i + 1, j < 0 ? n : j) });
      i = j < 0 ? n : j + 1;
      continue;
    }
    if (/[0-9]/.test(c)) {
      while (i < n && /[0-9A-Za-z_.]/.test(src[i]) && !(src[i] === '.' && !/[0-9]/.test(src[i + 1] ?? ''))) i++;
      continue;
    }
    if (isId(c)) {
      let j = i;
      while (j < n && isId(src[j])) j++;
      toks.push({ kind: 'id', v: src.slice(i, j), at: i });
      i = j;
      continue;
    }
    if (PUNCT.has(c)) {
      toks.push({ kind: 'p', v: c });
      i++;
      continue;
    }
    // Other operator characters (+ - * / % ^ | ~ and the like): one operator token per run.
    let j = i;
    while (j < n && /[-+*/%^|~<>=!&?.]/.test(src[j]) && !(src[j] === '/' && (src[j + 1] === '/' || src[j + 1] === '*')))
      j++;
    if (j === i) j = i + 1;
    toks.push({ kind: 'op', v: src.slice(i, j) });
    i = j;
  }
  return toks;
}

const MODIFIERS = new Set([
  'public',
  'open',
  'internal',
  'private',
  'fileprivate',
  'package',
  'static',
  'final',
  'override',
  'mutating',
  'nonmutating',
  'convenience',
  'required',
  'dynamic',
  'lazy',
  'weak',
  'unowned',
  'nonisolated',
  'indirect',
  'optional',
  'prefix',
  'postfix',
  'infix',
  'distributed',
  'consuming',
  'borrowing',
  'isolated',
  'async',
]);
const TYPES = new Set(['class', 'struct', 'enum', 'protocol', 'actor', 'extension']);
const MEMBERS = new Set([
  'func',
  'init',
  'deinit',
  'subscript',
  'var',
  'let',
  'case',
  'typealias',
  'associatedtype',
  'macro',
]);

/**
 * The declarations of one Swift file that could be public: `{ kind, owner: [type path], name,
 * access: 'public' | 'open' | 'other', spi }`, owner the enclosing types (or the extended type),
 * plus `types`: every type this file declares with its access (to resolve owners later).
 */
export function declarations(src) {
  const toks = lex(src);
  const decls = [];
  // Scope stack: { kind: 'type' | 'block', path, implicit (members public by default), spi }.
  let stack: any[] = [{ kind: 'type', path: [], implicit: false, spi: null, top: true }];
  const snapshots = [];
  let pending = null; // the type / extension declaration whose `{` comes next
  let mods = [],
    attrs = [],
    accessAt = null;
  const top = () => stack[stack.length - 1];
  const reset = () => {
    mods = [];
    attrs = [];
    accessAt = null;
  };
  const accessOf = (ms) =>
    ms.includes('open')
      ? 'open'
      : ms.includes('public')
        ? 'public'
        : ms.some((m) => ['internal', 'private', 'fileprivate', 'package'].includes(m))
          ? 'other'
          : null;
  const spiOf = (as) => as.find((a) => a.name === '_spi')?.arg ?? null;
  // Labels of a parameter clause starting at toks[k] === '(' : `name(a:b:)` part and the index after it.
  const params = (k) => {
    const labels = [];
    let depth = 0,
      seg = [],
      j = k;
    for (; j < toks.length; j++) {
      const t = toks[j];
      if (t.v === '(' || t.v === '[' || (t.v === '<' && depth > 0)) {
        depth++;
        if (depth === 1) continue;
      }
      if (t.v === ')' || t.v === ']' || (t.v === '>' && depth > 1)) {
        depth--;
        if (depth === 0) {
          if (seg.length) labels.push(seg);
          break;
        }
      }
      if (depth === 1 && t.v === ',') {
        labels.push(seg);
        seg = [];
        continue;
      }
      if (depth >= 1) seg.push(t);
    }
    const names = labels.map((s) => {
      const colon = s.findIndex((t) => t.v === ':');
      const head = (colon < 0 ? s : s.slice(0, colon)).filter(
        (t) => t.kind === 'id' && !['inout', 'borrowing', 'consuming', 'isolated', 'sending'].includes(t.v),
      );
      return head.length ? head[0].v : '_';
    });
    return { labels: names, end: j };
  };
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    if (t.kind === 'dir') {
      if (t.v === 'if') snapshots.push(stack.map((s) => ({ ...s })));
      else if (t.v === 'elseif' || t.v === 'else') {
        const s = snapshots[snapshots.length - 1];
        if (s) stack = s.map((x) => ({ ...x }));
      } else if (t.v === 'endif') snapshots.pop();
      pending = null;
      reset();
      continue;
    }
    const scope = top();
    if (t.v === '{') {
      if (pending && scope.kind === 'type') {
        stack.push({ kind: 'type', path: pending.path, implicit: pending.implicit, spi: pending.spi });
      } else {
        stack.push({ kind: 'block' });
      }
      pending = null;
      reset();
      continue;
    }
    if (t.v === '}') {
      if (stack.length > 1) stack.pop();
      pending = null;
      reset();
      continue;
    }
    if (scope.kind === 'block') continue;
    if (t.v === '@' && toks[k + 1]?.kind === 'id') {
      const a = { name: toks[k + 1].v, arg: null };
      k++;
      if (toks[k + 1]?.v === '(') {
        let depth = 0,
          arg = [];
        for (k++; k < toks.length; k++) {
          if (toks[k].v === '(') depth++;
          else if (toks[k].v === ')') {
            depth--;
            if (depth === 0) break;
          } else if (depth === 1) arg.push(toks[k].v);
        }
        a.arg = arg.join('');
      }
      attrs.push(a);
      continue;
    }
    if (t.kind !== 'id') {
      if (t.v === ';') reset();
      continue;
    }
    // `public(set)` / `private(set)`: setter access only.
    if (
      (t.v === 'private' || t.v === 'fileprivate' || t.v === 'internal' || t.v === 'public' || t.v === 'package') &&
      toks[k + 1]?.v === '('
    ) {
      k += 3;
      continue;
    }
    if (MODIFIERS.has(t.v) || (t.v === 'class' && ['func', 'var', 'subscript', 'let'].includes(toks[k + 1]?.v))) {
      if (t.v === 'public' || t.v === 'open') accessAt = t.at;
      mods.push(t.v);
      continue;
    }
    if (!TYPES.has(t.v) && !MEMBERS.has(t.v)) {
      reset();
      continue;
    }
    const explicit = accessOf(mods);
    const access = explicit ?? (scope.implicit ? 'public' : 'other');
    const spi = spiOf(attrs) ?? scope.spi;
    const owner = scope.path;
    if (TYPES.has(t.v)) {
      // Name: an identifier path (`A.B` for an extension), then generics / inheritance / where.
      let j = k + 1;
      const path = [];
      while (toks[j]?.kind === 'id') {
        path.push(toks[j].v);
        if (toks[j + 1]?.v === '.') j += 2;
        else {
          j++;
          break;
        }
      }
      if (!path.length) {
        reset();
        continue;
      }
      if (t.v === 'extension') {
        // Members of `public extension X` are public by default.
        pending = { path, implicit: explicit === 'public' || explicit === 'open', spi };
        if (accessAt != null)
          decls.push({
            kind: 'extension',
            owner,
            name: path.join('.'),
            access: 'other',
            spi,
            at: accessAt,
            extension: true,
          });
      } else {
        const full = [...owner, ...path];
        decls.push({ kind: t.v, owner, name: path.join('.'), access, spi, type: true, at: accessAt });
        // Protocol requirements and enum cases are as public as the type.
        pending = {
          path: full,
          implicit:
            (t.v === 'protocol' || t.v === 'enum') && (access === 'public' || access === 'open') ? 'members' : false,
          spi,
        };
        if (pending.implicit === 'members') pending.implicit = t.v === 'protocol' ? true : 'cases';
      }
      k = j - 1;
      reset();
      continue;
    }
    // A member at type scope.
    let name = '';
    let j = k + 1;
    if (t.v === 'func' || t.v === 'macro') {
      const nt = toks[j];
      if (!nt) break;
      if (nt.kind === 'id') {
        name = nt.v;
        j++;
      } else {
        // an operator function
        let op = '';
        while (toks[j] && toks[j].v !== '(' && toks[j].v !== '<') {
          op += toks[j].v;
          j++;
        }
        name = op;
      }
      if (toks[j]?.v === '<') {
        let d = 0;
        for (; j < toks.length; j++) {
          if (toks[j].v === '<') d++;
          else if (toks[j].v === '>' && --d === 0) {
            j++;
            break;
          }
        }
      }
      if (toks[j]?.v === '(') {
        const p = params(j);
        name += `(${p.labels.map((l) => l + ':').join('')})`;
        j = p.end + 1;
      }
    } else if (t.v === 'init' || t.v === 'subscript') {
      name = t.v;
      if (toks[j]?.v === '?' || toks[j]?.v === '!') {
        name += toks[j].v;
        j++;
      }
      if (toks[j]?.v === '<') {
        let d = 0;
        for (; j < toks.length; j++) {
          if (toks[j].v === '<') d++;
          else if (toks[j].v === '>' && --d === 0) {
            j++;
            break;
          }
        }
      }
      if (toks[j]?.v === '(') {
        const p = params(j);
        name += `(${p.labels.map((l) => l + ':').join('')})`;
        j = p.end + 1;
      }
    } else if (t.v === 'deinit') {
      reset();
      continue;
    } else if (t.v === 'case') {
      // Enum cases: each name of the list (`case a, b(Int), c = 1`); `implicit` of the enum.
      const caseAccess = explicit ?? (scope.implicit === 'cases' || scope.implicit === true ? 'public' : 'other');
      let d = 0;
      let expectName = true;
      for (; j < toks.length; j++) {
        const x = toks[j];
        if (x.v === '(' || x.v === '[') d++;
        else if (x.v === ')' || x.v === ']') d--;
        else if (d === 0 && x.v === ',') {
          expectName = true;
          continue;
        } else if (
          d === 0 &&
          (x.v === '}' ||
            x.v === '{' ||
            x.v === ';' ||
            (x.kind === 'id' && (TYPES.has(x.v) || MEMBERS.has(x.v) || MODIFIERS.has(x.v)))) &&
          !expectName
        )
          break;
        if (d === 0 && expectName && x.kind === 'id') {
          decls.push({ kind: 'case', owner, name: x.v, access: caseAccess, spi, at: accessAt });
          expectName = false;
        } else if (d === 0 && x.v === '=') expectName = false;
      }
      k = j - 1;
      reset();
      continue;
    } else {
      // var / let / typealias / associatedtype: the first name.
      if (toks[j]?.kind === 'id') {
        name = toks[j].v;
        j++;
      } else {
        reset();
        continue;
      }
    }
    const memberAccess = explicit ?? (scope.implicit === true ? 'public' : 'other');
    decls.push({ kind: t.v, owner, name, access: memberAccess, spi, at: accessAt });
    k = j - 1;
    reset();
  }
  return decls;
}

/** The public symbol lines of one module from its files' declarations. */
export function publicSymbols(module, fileDecls, others = new Map()) {
  const all = fileDecls.flat();
  // Types this module declares, by full path, and whether they are public (and their SPI group,
  // which also reaches extensions of them in the package's other modules: `others`).
  const declared = new Map(others);
  for (const d of all.filter((x) => x.type))
    declared.set([...d.owner, d.name].join('.'), { visible: d.access !== 'other', spi: d.spi });
  const out = new Set();
  for (const d of all) {
    if (d.access === 'other') continue;
    // Every owner prefix this module declares must be public (an extension of a type from another
    // module adds public API to it); a member of an SPI type, wherever it is declared, is SPI.
    let visible = true;
    let spi = d.spi;
    for (let i = 1; i <= d.owner.length; i++) {
      const owner = declared.get(d.owner.slice(0, i).join('.'));
      if (owner && !owner.visible) {
        visible = false;
        break;
      }
      spi ??= owner?.spi ?? null;
    }
    if (!visible) continue;
    const name = [...d.owner, d.name].join('.');
    out.add(`${module} ${d.kind} ${name}${spi ? ` spi(${spi})` : ''}`);
  }
  return [...out];
}

/** Public symbols of BakeNativeKit (`native/uikit/Sources`), sorted. */
export function scan(root = repo) {
  const targets = libraryTargets(readFileSync(join(root, 'Package.swift'), 'utf8')).filter(
    (t) => t.path === 'native/uikit/Sources',
  );
  const perTarget = targets.map((t) => ({
    name: t.name,
    decls: swiftFiles(join(root, t.path)).map((f) => declarations(readFileSync(f, 'utf8'))),
  }));
  // SPI types of every module: a public member added to one in another module's extension is SPI too.
  const spiTypes = new Map();
  for (const t of perTarget)
    for (const d of t.decls.flat())
      if (d.type && d.spi && d.access !== 'other')
        spiTypes.set([...d.owner, d.name].join('.'), { visible: true, spi: d.spi });
  const lines = [];
  for (const t of perTarget) if (t.decls.length) lines.push(...publicSymbols(t.name, t.decls, spiTypes));
  return [...new Set(lines)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export const HEADER = [
  '# The Swift public API of BakeNativeKit (native/uikit/Sources; generated by tools/check-swift-api.ts;',
  '# pnpm check fails when the sources differ). One line per symbol: <Module> <kind> <Owner.name(labels:)>[ spi(<group>)].',
  '# Add a line only for what an app must call; everything else stays internal or @_spi(Testing).',
];

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const lines = scan();
  const text = [...HEADER, ...lines].join('\n') + '\n';
  const file = join(repo, LIST);
  if (process.argv.includes('--write')) {
    writeFileSync(file, text);
    console.log(`${relative(repo, file)}: ${lines.length} public symbols`);
  } else {
    let have = [];
    try {
      have = readFileSync(file, 'utf8')
        .split('\n')
        .filter((l) => l && !l.startsWith('#'));
    } catch {}
    const want = new Set(lines),
      had = new Set(have);
    const added = lines.filter((l) => !had.has(l)),
      removed = have.filter((l) => !want.has(l));
    if (added.length || removed.length) {
      for (const l of added) console.error(`+ ${l}`);
      for (const l of removed) console.error(`- ${l}`);
      console.error(
        `\n${LIST}: the Swift public API changed (${added.length} added, ${removed.length} removed). A public symbol must be one an`,
      );
      console.error('app calls; otherwise make it internal or @_spi(Testing). When the change is meant, run');
      console.error('node tools/check-swift-api.ts --write and commit the list with it.');
      process.exit(1);
    }
    console.log(`${LIST}: ${lines.length} public symbols, as listed`);
  }
}
