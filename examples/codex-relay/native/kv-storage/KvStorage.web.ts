// KvStorage on the web: window.localStorage (synchronous, kept across reloads and browser
// restarts), each store's keys prefixed with "bakenative.kv.<id>/" so stores and other code on the
// origin never see each other's keys. Spec: KvStorage.native.ts.
//
// The generated glue checks argument types before these run (E_ARGUMENT); the checks here make the
// implementation refuse the same calls when it is called directly. A browser that blocks storage
// (disabled site data, some private modes) fails with E_UNAVAILABLE, a full quota with E_FAILED:
// nothing is silently dropped.
import { registerWebModule } from '@bake-native/core';
import type { KvStorage, KvStorageOptions } from './KvStorage.native';

const ID = /^[A-Za-z0-9._-]{1,64}$/;

function failure(code: string, message: string, cause?: unknown) {
  return Object.assign(new Error(message, cause === undefined ? undefined : { cause }), { code });
}

function key(value: unknown): string {
  if (typeof value !== 'string') throw failure('E_ARGUMENT', `the key must be a string, got ${value === null ? 'null' : typeof value}`);
  if (value === '') throw failure('E_ARGUMENT', 'the key is empty');
  return value;
}

function text(value: unknown): string {
  if (typeof value !== 'string') throw failure('E_ARGUMENT', `the value must be a string, got ${value === null ? 'null' : typeof value} (store numbers and booleans as text, objects as JSON)`);
  return value;
}

/** The key prefix of the store `options` names. */
function prefix(options: KvStorageOptions | null | undefined): string {
  if (options != null && (typeof options !== 'object' || Array.isArray(options)))
    throw failure('E_ARGUMENT', `the options must be { id?: string }, got ${Array.isArray(options) ? 'array' : typeof options}`);
  const id = options?.id ?? 'default';
  if (typeof id !== 'string' || !ID.test(id))
    throw failure('E_ARGUMENT', `the id must be 1 to 64 characters of A-Z a-z 0-9 . _ -, got ${JSON.stringify(id)}`);
  return `bakenative.kv.${id}/`;
}

function storage(): Storage {
  let s: Storage | null | undefined;
  try {
    s = globalThis.localStorage;
  } catch (e) {
    throw failure('E_UNAVAILABLE', `this browser blocks localStorage (${(e as Error).message})`, e);
  }
  if (!s) throw failure('E_UNAVAILABLE', 'this environment has no localStorage');
  return s;
}

function keysOf(s: Storage, p: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (k !== null && k.startsWith(p)) out.push(k.slice(p.length));
  }
  return out.sort();
}

const web: KvStorage = {
  getString(k, options) {
    const full = prefix(options) + key(k);
    return storage().getItem(full);
  },
  set(k, value, options) {
    const full = prefix(options) + key(k);
    const v = text(value);
    const s = storage();
    try {
      s.setItem(full, v);
    } catch (e) {
      throw failure('E_FAILED', `could not store "${k}": ${(e as Error).message}`, e);
    }
  },
  delete(k, options) {
    const full = prefix(options) + key(k);
    storage().removeItem(full);
  },
  contains(k, options) {
    const full = prefix(options) + key(k);
    return storage().getItem(full) !== null;
  },
  getAllKeys(options) {
    const p = prefix(options);
    return keysOf(storage(), p);
  },
  clearAll(options) {
    const p = prefix(options);
    const s = storage();
    for (const k of keysOf(s, p)) s.removeItem(p + k);
  },
};

registerWebModule('KvStorage', web);
