import assert from 'node:assert/strict';
import { test, vi } from 'vitest';
import { blobBytes, installWebFetch } from './web-fetch.js';
import { installWebSocket } from './web-socket.js';

function host() {
  const calls: any[] = [];
  const g: any = {
    URL,
    TextEncoder,
    TextDecoder,
    setTimeout,
    clearTimeout,
    __bnHostListeners: {},
    __bn: {
      invokeModule(name, method, args) {
        calls.push([name, method, args]);
        return true;
      },
    },
  };
  installWebFetch(g, null);
  installWebSocket(g, blobBytes);
  const emit = (id, type, data?) => g.__bnHostListeners.WebSocket[0]({ id, type, data });
  return { g, calls, emit };
}

test('invalid URLs, protocols and close requests never reach the transport', () => {
  const { g, calls } = host();
  for (const url of ['file:///bad', 'ws://host/#', 'relative']) {
    assert.throws(() => new g.WebSocket(url), { name: 'SyntaxError' });
  }
  for (const protocols of [['a', 'a'], ['not valid'], ['']]) {
    assert.throws(() => new g.WebSocket('wss://host', protocols), { name: 'SyntaxError' });
  }
  const ws = new g.WebSocket('https://host', 'chat');
  assert.throws(() => ws.send('early'), { name: 'InvalidStateError' });
  assert.throws(() => ws.close(1006), { name: 'InvalidAccessError' });
  assert.throws(() => ws.close(3001, '한'.repeat(42)), { name: 'SyntaxError' });
  assert.deepEqual(calls, [['WebSocket', 'open', [1, 'wss://host/', ['chat']]]]);
});

test('parallel sockets keep messages separate and terminal events fire exactly once', async () => {
  const { g, calls, emit } = host();
  const a = new g.WebSocket('ws://host');
  const b = new g.WebSocket('ws://host');
  const events: any[] = [];
  a.addEventListener('open', () => a.send(new g.Blob(['한'])), { once: true });
  a.onmessage = (e) => events.push(e.data);
  b.onerror = (e) => events.push([e.type, b.readyState]);
  b.onclose = (e) => events.push([e.type, e.code, e.wasClean]);
  emit(1, 'open', '');
  assert.deepEqual(calls[2][2], [1, new TextEncoder().encode('한')]);
  emit(1, 'message', new Uint8Array([255, 0]));
  assert.deepEqual(await events.pop().bytes(), new Uint8Array([255, 0]));
  a.binaryType = 'arraybuffer';
  emit(1, 'message', new Uint8Array([1, 2]));
  emit(2, 'error');
  emit(2, 'close');
  a.close(3002, 'bye');
  emit(1, 'message', 'late');
  assert.equal(a.readyState, a.CLOSING);
  emit(1, 'sent', 3);
  emit(1, 'close');
  assert.deepEqual(events, [new Uint8Array([1, 2]).buffer, ['error', 3], ['close', 1006, false]]);
});

test('close drains queued UTF-8 and binary messages before sending the close frame', () => {
  const { g, calls, emit } = host();
  const ws = new g.WebSocket('ws://host');
  emit(1, 'open');
  ws.send('한');
  ws.send(new Uint8Array([255]));
  assert.equal(ws.bufferedAmount, 4);
  ws.close(3001, 'end');
  ws.close();
  ws.send('ignored');
  assert.equal(ws.readyState, ws.CLOSING);
  emit(1, 'sent', 3);
  assert.equal(calls.length, 3);
  emit(1, 'sent', 1);
  assert.deepEqual(calls.slice(3), [['WebSocket', 'close', [1, 3001, 'end']]]);
  assert.equal(ws.bufferedAmount, 7);
  emit(1, 'close');
});

test('closing during the handshake cancels transport and ignores a late open', async () => {
  const { g, calls, emit } = host();
  const ws = new g.WebSocket('ws://host');
  const observed: string[] = [];
  const done = new Promise<void>((resolve) => {
    ws.onopen = () => observed.push('open');
    ws.onerror = () => observed.push('error');
    ws.onclose = (e) => {
      observed.push(String(e.code));
      resolve();
    };
  });
  ws.close();
  assert.deepEqual(calls[1], ['WebSocket', 'cancel', [1]]);
  emit(1, 'open');
  await done;
  assert.deepEqual(observed, ['error', '1006']);
});

test('missing required arguments fail before any network call', () => {
  const { g, calls, emit } = host();
  assert.throws(() => new g.WebSocket(), TypeError);
  const ws = new g.WebSocket('ws://host');
  emit(1, 'open');
  assert.throws(() => ws.send(), TypeError);
  assert.equal(calls.length, 1);
});

test('onmessage keeps its first registration position until cleared', () => {
  const { g, emit } = host();
  const ws = new g.WebSocket('ws://host');
  emit(1, 'open');
  const seen: string[] = [];
  ws.addEventListener('message', () => seen.push('first'));
  ws.onmessage = () => seen.push('old');
  ws.addEventListener('message', () => seen.push('last'));
  ws.onmessage = () => seen.push('replacement');
  emit(1, 'message', 'a');
  ws.onmessage = null;
  ws.onmessage = () => seen.push('new');
  emit(1, 'message', 'b');
  assert.deepEqual(seen, ['first', 'replacement', 'last', 'first', 'last', 'new']);
});

test('JSI transport exceptions and stalled sends terminate once without waiting for a host callback', async () => {
  vi.useFakeTimers();
  try {
    for (const failure of ['open', 'send', 'close', 'cancel', 'stall']) {
      const { g, emit } = host();
      const calls: string[] = [];
      g.__bn.invokeModule = (_, method) => {
        calls.push(method);
        if (method === failure || method === 'cancel') throw new Error('transport unavailable');
        return true;
      };
      const ws = new g.WebSocket('ws://host');
      const events: any[] = [];
      ws.onerror = () => events.push('error');
      ws.onclose = (event) => events.push([event.code, event.wasClean]);
      if (failure !== 'open') {
        if (failure !== 'cancel') emit(1, 'open');
        if (failure === 'send' || failure === 'stall') ws.send('pending');
        ws.close();
      }
      assert.deepEqual(events, []);
      await vi.advanceTimersByTimeAsync(30_010);
      emit(1, 'sent', 7);
      emit(1, 'close');
      assert.deepEqual(events, ['error', [1006, false]], failure);
      assert.equal(ws.readyState, ws.CLOSED);
      if (failure === 'stall') assert.deepEqual(calls, ['open', 'send', 'cancel']);
      assert.equal(vi.getTimerCount(), 0);
    }
  } finally {
    vi.useRealTimers();
  }
});

test('UTF-8 queue accounting includes unpaired surrogates and limits empty-message floods', () => {
  const { g, emit, calls } = host();
  const ws = new g.WebSocket('ws://host');
  emit(1, 'open');
  ws.send('Aé한🧁\ud800');
  assert.equal(ws.bufferedAmount, 13);
  emit(1, 'sent', 13);
  for (let i = 0; i < 16_384; i++) ws.send('');
  assert.equal(ws.readyState, ws.OPEN);
  ws.send('');
  assert.equal(ws.readyState, ws.CLOSING);
  assert.deepEqual(calls.at(-1), ['WebSocket', 'cancel', [1]]);
});

test('File uses the Blob binary path and keeps the exact range sent over JSI', () => {
  const { g, emit, calls } = host();
  const ws = new g.WebSocket('ws://host');
  emit(1, 'open');
  const source = new Uint8Array([99, 0, 128, 255, 99]);
  const file = new g.File([source.subarray(1, 4)], 'sample.bin');
  source.fill(0);
  ws.send(file);
  assert.deepEqual(calls.at(-1), ['WebSocket', 'send', [1, new Uint8Array([0, 128, 255])]]);
  assert.equal(ws.bufferedAmount, 3);
});
