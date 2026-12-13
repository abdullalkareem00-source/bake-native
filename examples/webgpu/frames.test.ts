import { expect, test, vi } from 'vitest';
import { frames } from './src/frames';
import { player } from './src/game';

test('aim is coalesced, holding the trigger drives play and pause freezes a pending attack', () => {
  const callbacks = new Map<number, FrameRequestCallback>();
  let id = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    callbacks.set(++id, cb);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (key: number) => callbacks.delete(key));
  function step() {
    expect(callbacks.size).toBe(1);
    const [key, cb] = callbacks.entries().next().value!;
    callbacks.delete(key);
    cb(key * 40);
  }
  try {
    const p = player();
    const feedback = vi.fn();
    const loop = frames(p, () => {}, feedback);
    loop.wake();
    loop.wake();
    step();
    expect(callbacks.size).toBe(0);
    loop.trigger(true);
    for (let i = 0; i < 8; i++) step();
    expect(feedback.mock.calls).toEqual([['kill']]);
    expect(p.heat).toBeGreaterThan(17);
    expect(p.enemies[1].attack).toBeLessThan(3.75);
    p.phase = 'paused';
    loop.release();
    const before = JSON.stringify(p);
    step();
    expect(JSON.stringify(p)).toBe(before);
    expect(feedback).toHaveBeenCalledTimes(1);
    expect(callbacks.size).toBe(0);
    p.phase = 'playing';
    loop.wake();
    step();
    expect(p.time).toBe(JSON.parse(before).time);
    loop.stop();
    expect(callbacks.size).toBe(0);
  } finally {
    vi.unstubAllGlobals();
  }
});
