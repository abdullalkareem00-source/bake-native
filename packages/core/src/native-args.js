// Argument checks of web modules against their spec, as the native hosts do them (Swift
// BakeNativeGenerated, Kotlin BakeNativeGenerated, Rust bake_runtime::modules): a call a host rejects with
// E_ARGUMENT is rejected on the web too, with the same message. Only the generated web glue
// (`<Name>Spec.js`, `bake build`) imports this; a native bundle never does.
//
// Types are compact descriptors the glue writes from the spec:
//   's' string  'n' number  'i' Int  'b' boolean  'u' unknown
//   { o: T } T | null   { a: T } T[]   { m: T } Record<string, T>   { e: [values] } a string union
//   { r: 'Name', f: [[field, T, optional?], ...] } a record
//   { u: 'Name', k: tag, c: [[value, [[field, T, optional?], ...]], ...] } a tagged union
// A member is [async (0 | 1), ...parameter types].
import { checkWebModule } from './native.js';

const SCALAR = { s: 'string', n: 'number', i: 'number', b: 'boolean', u: 'unknown' };
const quote = (v) => `'${v.replace(/'/g, "\\'")}'`;

/** The TypeScript string of a type, as the hosts write it (native-specs.ts tsType). */
export function typeScript(t) {
  if (typeof t === 'string') return SCALAR[t];
  if (t.o) return `${typeScript(t.o)} | null`;
  if (t.a) {
    const e = typeScript(t.a);
    return e.includes(' ') ? `(${e})[]` : `${e}[]`;
  }
  if (t.m) return `Record<string, ${typeScript(t.m)}>`;
  if (t.e) return t.e.map(quote).join(' | ');
  if (t.u)
    return t.c
      .map(
        ([value, f]) =>
          `{ ${[`${t.k}: ${quote(value)}`, ...f.map(([k, x, opt]) => `${k}${opt ? '?' : ''}: ${typeScript(x)}`)].join('; ')} }`,
      )
      .join(' | ');
  return t.f.length
    ? `{ ${t.f.map(([k, f, opt]) => `${k}${opt ? '?' : ''}: ${typeScript(f)}`).join('; ')} }`
    : 'Record<string, unknown>';
}

/** A value as the hosts name it in messages: "null", "boolean true", "number 42", "string \"x\"", "array", "object". */
export function describe(v) {
  if (v == null) return 'null';
  if (typeof v === 'boolean') return `boolean ${v}`;
  if (typeof v === 'number') return `number ${v}`;
  if (typeof v === 'string') {
    const c = [...v];
    return `string "${c.length > 40 ? `${c.slice(0, 40).join('')}…` : v}"`;
  }
  return Array.isArray(v) ? 'array' : 'object';
}

// A value of the wrong type ({ x: expected, g: got }) or a record's own error ({ m: message }).
const mismatch = (x, v) => ({ x, g: describe(v) });
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

function check(t, v) {
  if (v === undefined) v = null; // what crosses to a host: JSON-like values, undefined as null
  switch (t) {
    case 'u':
      return;
    case 's':
    case 'b':
      if (typeof v !== SCALAR[t]) throw mismatch(SCALAR[t], v);
      return;
    case 'n':
    case 'i':
      if (typeof v !== 'number') throw mismatch('number', v);
      // Int: a 64-bit integer (Swift Int(exactly:), Kotlin Long, Rust i64).
      if (t === 'i' && !(Number.isInteger(v) && v >= -(2 ** 63) && v < 2 ** 63)) throw mismatch('integer', v);
      return;
  }
  if (t.o) {
    if (v !== null) check(t.o, v);
    return;
  }
  if (t.e) {
    if (!t.e.includes(v)) throw mismatch(typeScript(t), v);
    return;
  }
  if (t.a) {
    if (!Array.isArray(v)) throw mismatch(typeScript(t), v);
    v.forEach((x, i) => {
      try {
        check(t.a, x);
      } catch (e) {
        throw e.x ? mismatch(`${e.x} at [${i}]`, x) : e;
      }
    });
    return;
  }
  if (!isObject(v)) throw mismatch(typeScript(t), v);
  if (t.m) {
    for (const k in v) check(t.m, v[k]);
    return;
  }
  if (t.u) {
    checkFields(t.u, unionCase(t, v), v);
    return;
  }
  // A record: fields it does not declare are ignored, as on every host.
  checkFields(t.r, t.f, v);
}

/** The fields of the case `v` (an object) of tagged union `t`, or a record error for its tag. */
function unionCase(t, v) {
  if (v[t.k] === undefined) throw { m: `${t.u}: missing field "${t.k}"` };
  const c = t.c.find(([value]) => value === v[t.k]);
  if (!c)
    throw {
      m: `${t.u}: field "${t.k}" expected ${t.c.map(([value]) => quote(value)).join(' | ')}, got ${describe(v[t.k])}`,
    };
  return c[1];
}

function checkFields(name, fields, v) {
  for (const [k, f, opt] of fields) {
    if (v[k] === undefined) {
      if (opt) continue;
      throw { m: `${name}: missing field "${k}"` };
    }
    try {
      check(f, v[k]);
    } catch (e) {
      throw { m: e.x ? `${name}: field "${k}" expected ${e.x}, got ${e.g}` : `${name}.${k}: ${e.m}` };
    }
  }
}

/** The E_ARGUMENT message of a call with `args` (no label), or undefined when the host takes it. */
export function argumentError(params, args) {
  const n = params.length;
  if (args.length > n) return `expected ${n ? `at most ${n}` : 'no'} argument${n === 1 ? '' : 's'}, got ${args.length}`;
  for (let i = 0; i < n; i++) {
    try {
      check(params[i], args[i]);
    } catch (e) {
      return `argument ${i}: ${e.x ? `expected ${e.x}, got ${i < args.length ? e.g : 'undefined'}` : e.m}`;
    }
  }
}

/**
 * An argument as the native hosts hand it to the implementation: a record's optional field that is
 * null (or undefined) is absent, as a Swift `nil` / Kotlin `null` / Rust `None` that goes back out
 * absent. Other values are passed as they are (a checked argument is never copied needlessly).
 */
export function normalize(t, v) {
  if (v == null || typeof t === 'string' || t.e) return v;
  if (t.o) return normalize(t.o, v);
  if (t.a) return Array.isArray(v) ? v.map((x) => normalize(t.a, x)) : v;
  if (t.m) return v;
  const fields = t.u ? (t.c.find(([value]) => value === v[t.k])?.[1] ?? []) : t.f;
  let out = v;
  for (const [k, f, opt] of fields) {
    if (!(k in v)) continue;
    if (opt && v[k] == null) {
      if (out === v) out = { ...v };
      delete out[k];
    } else if (typeof f !== 'string') {
      const n = normalize(f, v[k]);
      if (n !== v[k]) {
        if (out === v) out = { ...v };
        out[k] = n;
      }
    }
  }
  return out;
}

/** An implementation's error as the native hosts label it: `<Module>.<member>: <message>`, its
 *  code kept (E_NATIVE when it has none). */
function labeled(e, path) {
  const message = e instanceof Error ? e.message : String(e);
  return Object.assign(new Error(`${path}: ${message}`), {
    code: (e && typeof e.code === 'string' && e.code) || 'E_NATIVE',
  });
}

/** The generated glue of module `name`: `members` by name ([async, ...parameter types]). */
export function webSpec(name, members) {
  checkWebModule(name, (impl) => {
    const out = {};
    for (const k of new Set([...Object.keys(impl), ...Object.keys(members)])) {
      const m = members[k];
      if (!m || typeof impl[k] !== 'function') {
        if (k in impl) Object.defineProperty(out, k, { get: () => impl[k], enumerable: true, configurable: true });
        continue;
      }
      const [async, ...params] = m;
      out[k] = (...args) => {
        const message = argumentError(params, args);
        if (message === undefined) {
          const path = `${name}.${k}`;
          const values = args.map((a, i) => normalize(params[i], a));
          if (async)
            return Promise.resolve()
              .then(() => impl[k](...values))
              .catch((e) => {
                throw labeled(e, path);
              });
          try {
            return impl[k](...values);
          } catch (e) {
            throw labeled(e, path);
          }
        }
        const e = Object.assign(new Error(`${name}.${k}: ${message}`), { code: 'E_ARGUMENT' });
        if (async) return Promise.reject(e);
        throw e;
      };
    }
    return out;
  });
}
