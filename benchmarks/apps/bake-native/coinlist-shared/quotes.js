// Symmetric 5,000-coin 20 Hz quote feed shared by BakeNative (React) and BakeNative (Octane)
// Benchmark A apps — matches benchmarks/apps/nitro/coinlist.tsx and benchmarks/apps/react-native/App.tsx
// (5,000 coins, 48-point sparkline series, 50 ms = 20 Hz tick mutating 4 visible rows per tick).

import coinsFile from '../../../.cache/coins.json' with { type: 'json' };

export function formatPrice(p) {
  if (p < 1) return '$' + p.toPrecision(4);
  const price = p.toFixed(2);
  return '$' + (price.length <= 6 ? price : price.replace(/\B(?=(?:\d{3})+\.)/g, ','));
}

export function formatChange(c) {
  return (c >= 0 ? '+' : '') + c.toFixed(2) + '%';
}

export function seriesPoints(series, w = 96, h = 32, out = new Float32Array(series.length * 2)) {
  let min = Infinity;
  let max = -Infinity;
  const n = series.length;
  for (let i = 0; i < n; i++) {
    const v = series[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = max - min || 1;
  const denom = Math.max(1, n - 1);
  for (let i = 0; i < n; i++) {
    out[i * 2] = (w * i) / denom;
    out[i * 2 + 1] = max === min ? h / 2 : h - (h * (series[i] - min)) / span;
  }
  return out;
}

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const avatarStyles = new Map();

export const COINS = coinsFile.coins.map((c) => {
  let avatarStyle = avatarStyles.get(c.color);
  if (!avatarStyle) {
    avatarStyle = Object.freeze({
      width: '32px',
      height: '32px',
      borderRadius: '16px',
      flexShrink: 0,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.color,
    });
    avatarStyles.set(c.color, avatarStyle);
  }
  return {
    ...c,
    avatarStyle,
    series: c.series.slice(),
    points: seriesPoints(c.series),
    sparePoints: undefined,
    flash: 0,
  };
});

function makeQuotes(coins, seed = 20261204) {
  const byId = new Map(coins.map((c) => [c.id, c]));
  const listeners = new Map();
  const versions = new Map();
  const random = seeded(seed);

  const bump = (id) => {
    versions.set(id, (versions.get(id) ?? 0) + 1);
    const set = listeners.get(id);
    if (set) {
      for (const listener of set) listener();
    }
  };

  function tickVisible4() {
    const shown = [];
    listeners.forEach((_, id) => shown.push(id));
    if (shown.length === 0) return;
    const count = Math.min(4, shown.length);
    for (let i = 0; i < count; i++) {
      const idx = Math.floor(random() * shown.length);
      const id = shown.splice(idx, 1)[0];
      const coin = byId.get(id);
      if (!coin) continue;
      const move = (random() * 2 - 1) * 0.015;
      coin.price *= 1 + move;
      coin.change24h += move * 100;
      const series = coin.series;
      for (let s = 1; s < series.length; s++) series[s - 1] = series[s];
      series[series.length - 1] = coin.price;
      const previous = coin.points;
      coin.points = seriesPoints(series, 96, 32, coin.sparePoints);
      coin.sparePoints = previous;
      coin.flash = move >= 0 ? 1 : -1;
      bump(id);
    }
  }

  return {
    get: (id) => byId.get(id),
    subscribe(id, listener) {
      let set = listeners.get(id);
      if (!set) {
        set = new Set();
        listeners.set(id, set);
      }
      set.add(listener);
      return () => {
        set.delete(listener);
        if (set.size === 0) listeners.delete(id);
      };
    },
    version: (id) => versions.get(id) ?? 0,
    start() {
      const timer = setInterval(tickVisible4, 50);
      return () => clearInterval(timer);
    },
  };
}

export const QUOTES = makeQuotes(COINS);
