// The web half of `clock` (@bake-native/testing): a fake clock installed before the app's
// scripts (web({ initScripts })), so the same e2e test drives time on web as `bake inspect clock`
// does on a native driven clock. Date.now / new Date() / performance.now read virtual time that
// starts at 2026-01-01T00:00:00Z (the native driven default); setTimeout / setInterval /
// requestAnimationFrame fire only when the test advances time (rAF on 16.67 ms frame slots).
// Math.random is the native driven default's sequence (mulberry32, seed 1).
// CSS animations and transitions (Web Animations) follow the clock too: each one is paused when
// the clock first sees it (it started at that virtual time: after the timer that caused it, or
// at the current time for one an input started) and its currentTime is set from the clock at
// every step, so a screenshot shows the frame of the virtual time, as a native driven clock does.
//
// Page API (window.__bakeClock): advance(ms), settle(maxMs), sync(), now(), pending().

export function installFakeClock() {
  const w = window;
  if (w.__bakeClock) return;
  const START_MS = 1767225600000;
  const FRAME = 1000 / 60;
  const RealDate = w.Date;
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  // The browser's own frames: work the page does in real time (an input's commit, layout
  // observers, font loads) lands before a step reads or moves the clock.
  const realRaf = w.requestAnimationFrame.bind(w);
  const realFrames = (n) =>
    new Promise((resolve) => {
      const step = (k) => (k <= 0 ? resolve() : realRaf(() => step(k - 1)));
      step(n);
    });
  const quiesce = async () => {
    if (w.document && w.document.fonts) await w.document.fonts.ready;
    await realFrames(2);
  };
  const schedule = (fn, ms, args, repeat, frame) => {
    if (typeof fn !== 'function') return 0;
    const id = nextId++;
    const delay = Math.max(0, Number(ms) || 0);
    const due = frame ? (Math.floor(now / FRAME) + 1) * FRAME : now + delay;
    timers.set(id, { id, fn, args, delay, repeat, frame, due });
    return id;
  };
  const cancel = (id) => {
    timers.delete(id);
  };
  w.setTimeout = (fn, ms, ...args) => schedule(fn, ms, args, false, false);
  w.setInterval = (fn, ms, ...args) => schedule(fn, ms, args, true, false);
  w.clearTimeout = cancel;
  w.clearInterval = cancel;
  w.requestAnimationFrame = (fn) => schedule(fn, 0, [], false, true);
  w.cancelAnimationFrame = cancel;
  class BakeDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(START_MS + now);
      else super(...args);
    }
    static now() {
      return Math.floor(START_MS + now);
    }
  }
  w.Date = BakeDate;
  const perf = w.performance;
  perf.now = () => now;
  // mulberry32, seed 1 as a native driven clock.
  let seed = 1;
  w.Math.random = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Web Animations on the virtual clock: start time per animation, in virtual ms.
  const born = new WeakMap();
  /** Moves every animation to the clock; the number it saw for the first time. */
  const syncAnimations = () => {
    const d = w.document;
    if (!d || typeof d.getAnimations !== 'function') return 0;
    let fresh = 0;
    for (const a of d.getAnimations()) {
      let t0 = born.get(a);
      if (t0 === undefined) {
        fresh += 1;
        t0 = now;
        born.set(a, t0);
        try {
          a.pause();
        } catch {}
      }
      try {
        a.currentTime = now - t0;
      } catch {}
    }
    return fresh;
  };
  /** Real frames until a frame starts no animation the clock has not seen (at most 30). */
  const settleAnimations = async () => {
    let seen = 0;
    for (let i = 0; i < 30; i++) {
      await quiesce();
      const fresh = syncAnimations();
      if (fresh === 0) return seen;
      seen += fresh;
    }
    return seen;
  };

  const earliest = (limit) => {
    let best = null;
    for (const t of timers.values())
      if (t.due <= limit && (!best || t.due < best.due || (t.due === best.due && t.id < best.id))) best = t;
    return best;
  };
  const fire = async (t) => {
    now = Math.max(now, t.due);
    if (t.repeat) t.due = now + Math.max(t.delay, 1);
    else timers.delete(t.id);
    try {
      if (t.frame) t.fn(now);
      else t.fn(...t.args);
    } catch (e) {
      setTimeoutReal(() => {
        throw e;
      });
    }
    // Let promise jobs (state updates, commits) run between timers, as an event loop would.
    await Promise.resolve();
    await Promise.resolve();
    // Animations this timer started begin at its time.
    syncAnimations();
  };
  const setTimeoutReal = (fn) => Promise.resolve().then(fn);
  w.__bakeClock = {
    async advance(ms) {
      // Animations an input started since the last step begin now.
      await settleAnimations();
      const limit = now + Math.max(0, Number(ms) || 0);
      for (let t = earliest(limit); t; t = earliest(limit)) await fire(t);
      now = limit;
      syncAnimations();
      return now;
    },
    // Every timer due within maxMs of now, in order; time ends at the last one that fired.
    async settle(maxMs) {
      await settleAnimations();
      const limit = now + (maxMs ?? 10000);
      for (let t = earliest(limit); t; t = earliest(limit)) await fire(t);
      syncAnimations();
      return now;
    },
    // Every animation at the current virtual time (before a screenshot).
    // Returns how many animations it saw for the first time.
    async sync() {
      return settleAnimations();
    },
    now: () => now,
    pending: () => timers.size,
  };
}
