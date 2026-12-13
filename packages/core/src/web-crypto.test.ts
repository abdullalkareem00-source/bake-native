// node --test packages/core/src/web-crypto.test.ts
// crypto.getRandomValues / randomUUID on the native targets (web-crypto.js), checked against
// node's own Web Crypto (the same errors Chromium throws) with a fake core random source.
import assert from 'node:assert/strict';
import { randomBytes, webcrypto } from 'node:crypto';
import { test } from 'vitest';
import { MAX_RANDOM_BYTES, installWebCrypto } from './web-crypto.js';

/** A Hermes-like global and a fake `__bakeRandomWords` that records each count. */
function sandbox(words = (n) => [...new Uint32Array(randomBytes(n * 4).buffer)]) {
  const calls = [];
  const g = {
    __bakeRandomWords: (n) => {
      calls.push(n);
      return words(n);
    },
  };
  installWebCrypto(g);
  return { g, calls };
}

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test('randomUUID: RFC 4122 version 4, lowercase, unique', () => {
  const { g } = sandbox();
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const id = g.crypto.randomUUID();
    assert.match(id, UUID_V4);
    seen.add(id);
  }
  assert.equal(seen.size, 2000);
});

test('randomUUID: version and variant bits are forced over all-ones and all-zeros bytes', () => {
  assert.equal(sandbox((n) => Array(n).fill(0xffffffff)).g.crypto.randomUUID(), 'ffffffff-ffff-4fff-bfff-ffffffffffff');
  assert.equal(sandbox((n) => Array(n).fill(0)).g.crypto.randomUUID(), '00000000-0000-4000-8000-000000000000');
});

test('randomUUID: bytes in order from the words, little-endian', () => {
  const { g, calls } = sandbox(() => [0x03020100, 0x07060504, 0x0b0a0908, 0x0f0e0d0c]);
  assert.equal(g.crypto.randomUUID(), '00010203-0405-4607-8809-0a0b0c0d0e0f');
  assert.deepEqual(calls, [4]);
});

test('getRandomValues: fills every integer array type and returns it', () => {
  const { g } = sandbox((n) => Array(n).fill(0xa5a5a5a5));
  for (const T of [
    Int8Array,
    Uint8Array,
    Uint8ClampedArray,
    Int16Array,
    Uint16Array,
    Int32Array,
    Uint32Array,
    BigInt64Array,
    BigUint64Array,
  ]) {
    const a = new T(5);
    assert.equal(g.crypto.getRandomValues(a), a, T.name);
    assert.deepEqual([...new Uint8Array(a.buffer)], Array(a.byteLength).fill(0xa5), T.name);
  }
});

test('getRandomValues: asks for whole words and fills only the view', () => {
  const { g, calls } = sandbox((n) => Array(n).fill(0xffffffff));
  const buffer = new Uint8Array(16);
  g.crypto.getRandomValues(buffer.subarray(3, 8));
  assert.deepEqual([...buffer], [0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(calls, [2]);
  g.crypto.getRandomValues(new Uint8Array(0));
  assert.deepEqual(calls, [2], 'an empty view asks the core for nothing');
});

test('getRandomValues: 65536 bytes fill, 65537 is a QuotaExceededError (as Chromium)', () => {
  const { g, calls } = sandbox();
  g.crypto.getRandomValues(new Uint8Array(MAX_RANDOM_BYTES));
  g.crypto.getRandomValues(new Uint32Array(MAX_RANDOM_BYTES / 4));
  assert.deepEqual(calls, [16384, 16384]);
  for (const c of [g.crypto, webcrypto]) {
    assert.throws(
      () => c.getRandomValues(new Uint8Array(MAX_RANDOM_BYTES + 1)),
      (e) => e.name === 'QuotaExceededError' && e.code === 22,
    );
  }
  assert.deepEqual(calls, [16384, 16384]);
});

test('getRandomValues: float arrays and DataView are a TypeMismatchError; non-views a TypeError', () => {
  const { g } = sandbox();
  for (const c of [g.crypto, webcrypto]) {
    for (const a of [new Float32Array(4), new Float64Array(4), new DataView(new ArrayBuffer(4))]) {
      assert.throws(
        () => c.getRandomValues(a),
        (e) => e.name === 'TypeMismatchError' && e.code === 17,
        `${a}`,
      );
    }
  }
  // Chromium's WebIDL check (node throws TypeMismatchError here instead).
  for (const a of [[1, 2, 3], new ArrayBuffer(4), null, 'abc', 4]) {
    assert.throws(
      () => g.crypto.getRandomValues(a),
      {
        name: 'TypeError',
        message: "Failed to execute 'getRandomValues' on 'Crypto': parameter 1 is not of type 'ArrayBufferView'.",
      },
      String(a),
    );
  }
  assert.throws(() => g.crypto.getRandomValues(), TypeError);
  assert.ok(new g.DOMException('x', 'TypeMismatchError') instanceof Error);
});

test('methods called on anything but crypto: Illegal invocation (as Chromium)', () => {
  const { g } = sandbox();
  const { getRandomValues, randomUUID } = g.crypto;
  assert.throws(() => getRandomValues(new Uint8Array(1)), { name: 'TypeError', message: 'Illegal invocation' });
  assert.throws(() => randomUUID(), { name: 'TypeError', message: 'Illegal invocation' });
  assert.match(randomUUID.call(g.crypto), UUID_V4);
  assert.equal(g.crypto.getRandomValues.bind(g.crypto)(new Uint8Array(2)).length, 2);
});

test('crypto.subtle is undefined, the methods live on the prototype (the bake traps shadow them)', () => {
  const { g } = sandbox();
  assert.equal(g.crypto.subtle, undefined);
  assert.equal(Object.keys(g.crypto).length, 0);
  assert.equal(typeof Object.getPrototypeOf(g.crypto).randomUUID, 'function');
  assert.equal(Object.prototype.toString.call(g.crypto), '[object Crypto]');
});

test('an existing crypto is kept; a runtime without the random source fails with NotSupportedError', () => {
  const own = {};
  const g = { crypto: own };
  assert.equal(installWebCrypto(g), own);
  const old = {};
  installWebCrypto(old);
  assert.throws(
    () => old.crypto.randomUUID(),
    (e) => e.name === 'NotSupportedError' && /update the app binary/.test(e.message),
  );
});

test("bake build's layout preview (no core) gets zero bytes instead of an error", () => {
  const g = { __bakeBakePreview: true };
  installWebCrypto(g);
  assert.equal(g.crypto.randomUUID(), '00000000-0000-4000-8000-000000000000');
});
