// Live quotes for the coin list: about once a second, about a tenth of the rows on screen get a
// new price. Seeded, and started only after the list mounts, so the first screen (the baked frame)
// is always the generated data. A row subscribes to its own coin: a quote renders that row alone.

export type Coin = {
  id: string;
  name: string;
  ticker: string;
  price: number;
  change24h: number;
  series: number[];
  color: string;
  /** +1 or -1 while the last quote's flash shows, else 0. */
  flash: number;
};

type Listener = () => void;

/** mulberry32: the same quotes on every run. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const QUOTE_INTERVAL = 1000;
const FLASH = 600;
const SHARE = 0.1;

export function makeQuotes(coins: Coin[], seed = 20261204) {
  const byId = new Map(coins.map((c) => [c.id, c]));
  const listeners = new Map<string, Set<Listener>>();
  const versions = new Map<string, number>();
  const random = seeded(seed);
  const bump = (id: string) => {
    versions.set(id, (versions.get(id) ?? 0) + 1);
    for (const listener of listeners.get(id) ?? []) listener();
  };

  /** One quote round: a tenth (at least one) of the subscribed rows, each up or down by up to 1.5%. */
  function round() {
    const shown = [...listeners.keys()];
    if (!shown.length) return [];
    const count = Math.max(1, Math.round(shown.length * SHARE));
    const picked: Coin[] = [];
    for (let i = 0; i < count && shown.length; i++) {
      const id = shown.splice(Math.floor(random() * shown.length), 1)[0];
      const coin = byId.get(id)!;
      const move = (random() * 2 - 1) * 0.015;
      coin.price *= 1 + move;
      coin.change24h += move * 100;
      coin.series = [...coin.series.slice(1), coin.price];
      coin.flash = move >= 0 ? 1 : -1;
      picked.push(coin);
      bump(id);
    }
    return picked;
  }

  return {
    get: (id: string) => byId.get(id)!,
    subscribe(id: string, listener: Listener) {
      let set = listeners.get(id);
      if (!set) listeners.set(id, (set = new Set()));
      set.add(listener);
      return () => {
        set.delete(listener);
        if (!set.size) listeners.delete(id);
      };
    },
    version: (id: string) => versions.get(id) ?? 0,
    round,
    /** Quotes every QUOTE_INTERVAL; each flash ends FLASH ms after its quote. Returns the stop. */
    start() {
      const flashes = new Set<ReturnType<typeof setTimeout>>();
      const timer = setInterval(() => {
        const picked = round();
        if (!picked.length) return;
        const end = setTimeout(() => {
          flashes.delete(end);
          for (const coin of picked)
            if (coin.flash) {
              coin.flash = 0;
              bump(coin.id);
            }
        }, FLASH);
        flashes.add(end);
      }, QUOTE_INTERVAL);
      return () => {
        clearInterval(timer);
        for (const end of flashes) clearTimeout(end);
      };
    },
  };
}

export type Quotes = ReturnType<typeof makeQuotes>;
