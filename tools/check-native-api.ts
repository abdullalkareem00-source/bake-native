#!/usr/bin/env node
// Review changes to native/native-public-api.txt before running this with --write.
import { readFileSync, writeFileSync } from 'node:fs';

const repo = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, repo), 'utf8');
const gpui = 'native/rust/crates/bake-host-gpui/src/';
const list = 'native/native-public-api.txt';

// Treat nested groups as single tokens at their enclosing scope. This keeps bodies, macro
// arguments and parameter lists out of the item walker.
const lex =
  /\/\/[^\n]*|\/\*[\s\S]*?\*\/|(?:br|r)(#*)"[\s\S]*?"\1|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])'|[A-Za-z_]\w*|\d[\w.]*|::|->|=>|[^\s]/g;
const close = { '(': ')', '[': ']', '{': '}' };

function tokens(source) {
  const root = [];
  const stack = [root];
  for (const [text] of source.matchAll(lex)) {
    if (text.startsWith('//') || text.startsWith('/*')) continue;
    const scope = stack.at(-1);
    if (Object.hasOwn(close, text)) {
      const group = { open: text, items: [] };
      scope.push(group);
      stack.push(group.items);
    } else if (Object.values(close).includes(text)) {
      const parent = stack.at(-2)?.at(-1);
      if (close[parent?.open] !== text) throw new Error('Unbalanced delimiters');
      stack.pop();
    } else {
      scope.push(text);
    }
  }
  if (stack.length !== 1) throw new Error('Unclosed group');
  return root;
}

function render(items) {
  return items
    .map((item) =>
      typeof item === 'string' ? item : [item.open, render(item.items), close[item.open]].filter(Boolean).join(' '),
    )
    .join(' ');
}

function attributes(items) {
  let end = 0;
  while (items[end] === '#' && items[end + 1]?.open === '[') end += 2;
  return [render(items.slice(0, end)), items.slice(end)];
}

// Only these exact cfg guards put an item in an opt-in tier. A hidden doc attribute alone does
// not restrict who can call a Rust item.
const optIn = new Set([
  'cfg ( feature = "testing" )',
  'cfg ( feature = "generated" )',
  'cfg ( all ( windows , feature = "testing" ) )',
  'cfg ( all ( windows , feature = "generated" ) )',
]);
const gated = (attrs) => [...attrs.matchAll(/# \[ (.*?) \]/g)].some(([, attr]) => optIn.has(attr));
const isPublic = (items) => items[0] === 'pub' && items[1]?.open !== '(';
const isMacro = (items) => items.includes('!') && !items.includes('fn');

function* declarations(items) {
  while (items.length) {
    // Crate/module inner attributes.
    if (items[0] === '#' && items[1] === '!') {
      items = items.slice(3);
      continue;
    }
    const [attrs, rest] = attributes(items);
    let end = rest.findIndex((token) => token === ';' || token.open === '{');
    if (end < 0) throw new Error('Unsupported Rust item: ' + render(rest.slice(0, 12)));
    let body = rest[end].open === '{' ? rest[end] : undefined;
    // use trees can contain braces; they still end at the semicolon.
    if (rest.slice(0, 3).includes('use') && body) {
      end = rest.indexOf(';', end + 1);
      body = undefined;
    }
    if (end < 0) throw new Error('Unterminated use');
    yield { attrs, head: rest.slice(0, end), body };
    items = rest.slice(end + 1);
    if (body && items[0] === ';') items = items.slice(1);
  }
}

function commaItems(items) {
  const parts = [];
  let start = 0;
  let angles = 0;
  for (const [i, token] of items.entries()) {
    if (token === '<') angles++;
    if (token === '>') angles--;
    if (token === ',' && angles === 0) {
      parts.push(items.slice(start, i));
      start = i + 1;
    }
  }
  if (start < items.length) parts.push(items.slice(start));
  return parts;
}

function usePaths(items, prefix = []) {
  const group = items.at(-1);
  if (group?.open === '{')
    return commaItems(group.items).flatMap((item) => usePaths(item, [...prefix, ...items.slice(0, -1)]));
  if (items.includes('*')) throw new Error('Glob export in the consumer API: ' + render([...prefix, ...items]));
  return [[...prefix, ...items]];
}

const rust = new Map();
const sourceItems = (path) => {
  if (!rust.has(path)) rust.set(path, [...declarations(tokens(read(path)))]);
  return rust.get(path);
};
const line = (prefix, attrs, text) => [prefix, attrs, text].filter(Boolean).join(' ');

function exportedItem(path, name, scope) {
  const items = sourceItems(path);
  const item = items.find(({ head }) => isPublic(head) && (head[2] === name || head[3] === name));
  if (!item) throw new Error('Cannot resolve public Rust export: ' + name + ' in ' + path);
  return describeItem(item, items, scope + name);
}

function describeItem({ attrs, head, body }, siblings, name) {
  const tuple = head[1] === 'struct' && head.at(-1)?.open === '(';
  const lines = [line('rust ' + name, attrs, render(tuple ? head.slice(0, -1) : head))];
  if (head[1] === 'struct' || head[1] === 'enum' || head[1] === 'union') {
    for (const member of commaItems(tuple ? head.at(-1).items : (body?.items ?? []))) {
      const [attr, field] = attributes(member);
      if (!gated(attr) && (head[1] === 'enum' || isPublic(field))) {
        lines.push(line('rust ' + name, attr, render(field)));
      }
    }
  }
  if (head[1] === 'trait') throw new Error('Add trait member extraction for ' + name);
  for (const impl of siblings.filter(
    ({ head: h, attrs: a }) =>
      (h[0] === 'impl' || (h[0] === 'unsafe' && h[1] === 'impl')) && h.at(-1) === head[2] && !gated(a),
  )) {
    if (impl.head.includes('for')) {
      lines.push(line('rust ' + name, impl.attrs, render(impl.head)));
      continue;
    }
    for (const { attrs: a, head: member } of declarations(impl.body.items)) {
      if (isMacro(member) && !gated(a)) throw new Error('Macro in consumer API impl for ' + name);
      if (isPublic(member) && !gated(a)) lines.push(line('rust ' + name, a, render(member)));
    }
  }
  return lines;
}

function rustSurface(items, scope = 'bake_host_gpui::') {
  const lines = [];
  for (const item of items) {
    const { attrs, head, body } = item;
    if (gated(attrs)) continue;
    if (isMacro(head)) throw new Error('Macro in consumer API scope ' + scope);
    if (!isPublic(head)) continue;
    lines.push(line('rust ' + scope, attrs, render(head)));
    if (head[1] === 'mod') {
      lines.push(
        ...rustSurface(
          body ? [...declarations(body.items)] : sourceItems(gpui + head[2] + '.rs'),
          scope + head[2] + '::',
        ),
      );
    } else if (head[1] === 'use') {
      for (const path of usePaths(head.slice(2))) {
        const parts = path.filter((token) => token !== '::' && token !== 'crate');
        if (parts.length !== 2) throw new Error('Unsupported Rust re-export: ' + render(path));
        lines.push(...exportedItem(gpui + parts[0] + '.rs', parts[1], scope));
      }
    } else {
      lines.push(...describeItem(item, items, scope + head[2]));
    }
  }
  return lines;
}

const headers = [
  'native/rust/crates/bake-core/include/bake_core.h',
  'native/jsi/bake_jsi_c.h',
  'native/hermes/BakeNativeHermes/include/bakenative_native_modules.h',
];
function cSurface(path) {
  const src = read(path);
  const prefix = 'c ' + path.split('/').at(-1) + ' ';
  const directives =
    src.match(/^\s*#[^\S\n]*(?:include|define|if|ifdef|ifndef|elif|else|endif|pragma)\b[^\r\n]*/gm) ?? [];
  // Keep includes in the reviewed surface too. Including a runtime header would expose the
  // entire private protocol even if the declarations in this file were untouched.
  const preprocessor = directives.map((directive, i) => prefix + String(i).padStart(2, '0') + ' ' + directive.trim());
  const declarations = src.replace(/^\s*#[^\r\n]*/gm, '').replace(/^extern "C" \{\s*$|^\}\s*$/gm, '');
  return [
    ...preprocessor,
    ...tokens(declarations)
      .reduce(
        (lines, token) => {
          if (token === ';') {
            lines.push([]);
          } else {
            lines.at(-1).push(token);
          }
          return lines;
        },
        [[]],
      )
      .filter((items) => items.length)
      .map((items) => prefix + render(items)),
  ];
}

if (!/^default\s*=\s*\[\s*\]\s*$/m.test(read(gpui + '../Cargo.toml'))) {
  throw new Error('The GPUI desktop host default features must stay empty to keep opt-in APIs private.');
}
const actual = [...new Set([...headers.flatMap(cSurface)])].sort();
const title = '# Native C ABI and consumer headers. Regenerate with node tools/check-native-api.ts --write.\n';
const data = title + actual.join('\n') + '\n';
if (process.argv.includes('--write')) {
  writeFileSync(new URL(list, repo), data);
} else {
  const expected = read(list).replaceAll('\r\n', '\n');
  if (data !== expected) {
    const old = new Set(expected.trimEnd().split('\n').slice(1));
    for (const entry of actual) if (!old.delete(entry)) console.error('+ ' + entry);
    for (const entry of old) console.error('- ' + entry);
    console.error(list + ' changed.');
    process.exitCode = 1;
  } else {
    console.log('Native C ABI and consumer headers match the reviewed list (' + actual.length + ' entries).');
  }
}
