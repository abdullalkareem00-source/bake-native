import { expect, test, vi } from 'vitest';
import './native/haptics/Haptics.web';
import { feedback } from './src/feedback';
import { frames } from './src/frames';
import { player } from './src/game';

test('an accepted shot plays one cue for its outcome and rejected inputs stay silent', () => {
  const vibrate = vi.fn();
  vi.stubGlobal('navigator', { vibrate });
  vi.stubGlobal('requestAnimationFrame', () => 1);
  try {
    const p = player();
    const loop = frames(p, () => {}, feedback);
    p.enemies[0].hp = 2;
    loop.trigger(true);
    loop.trigger(true);
    expect(vibrate.mock.calls).toEqual([[25]]);
    p.cooldown = 0;
    loop.trigger(true);
    loop.dash();
    loop.dash();
    expect(vibrate.mock.calls).toEqual([[25], [35], [5]]);
    p.phase = 'paused';
    p.cooldown = p.dash = 0;
    loop.release();
    loop.trigger(true);
    loop.dash();
    expect(vibrate).toHaveBeenCalledTimes(3);
  } finally {
    vi.unstubAllGlobals();
  }
});

test('damage takes priority over an automatic hit and a lethal impact ends feedback', () => {
  const events = vi.fn();
  let tick: FrameRequestCallback;
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => {
    tick = fn;
    return 1;
  });
  try {
    const p = player();
    const loop = frames(p, () => {}, events);
    p.enemies[0].hp = 3;
    loop.trigger(true);
    p.cooldown = 0;
    p.enemies[1].attack = 0;
    tick!(0);
    expect(p.enemies[0].hp).toBe(1);
    expect(events.mock.calls).toEqual([['hit'], ['hurt']]);
    p.shield = 20;
    p.enemies[2].attack = 0;
    tick!(16);
    expect(events.mock.calls).toEqual([['hit'], ['hurt'], ['lost']]);
    expect(p.phase).toBe('lost');
  } finally {
    vi.unstubAllGlobals();
  }
});
