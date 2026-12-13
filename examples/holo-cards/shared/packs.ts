// What a new pack holds: five cards, weighted by rarity. Pure: the caller passes the random
// source (Math.random when a pack opens), so a render never rolls and a test can check the odds.

export type Rarity = 'common' | 'rare' | 'secret';
type Odds = Record<Rarity, number>;

/** The chance of each rarity in the first four slots and in the last (rare or better more often). */
export const ODDS: { slot: Odds; last: Odds } = {
  slot: { common: 0.75, rare: 0.21, secret: 0.04 },
  last: { common: 0.35, rare: 0.5, secret: 0.15 },
};
export const PACK_SIZE = 5;
const RARITIES: Rarity[] = ['common', 'rare', 'secret'];

/** The rarity `u` (0 <= u < 1) lands on in `odds`. */
export function rarityAt(odds: Odds, u: number): Rarity {
  let edge = 0;
  for (const rarity of RARITIES) {
    edge += odds[rarity];
    if (u < edge) return rarity;
  }
  return RARITIES[RARITIES.length - 1];
}

/**
 * Five cards from `cards`, no card twice in one pack: each slot draws its rarity, then a card of
 * that rarity not drawn yet (a lower rarity when none is left).
 */
export function openPack<T extends { rarity: Rarity }>(cards: readonly T[], random: () => number): T[] {
  const pulled: T[] = [];
  for (let slot = 0; slot < PACK_SIZE; slot++) {
    const odds = slot === PACK_SIZE - 1 ? ODDS.last : ODDS.slot;
    let rarity = rarityAt(odds, random());
    for (;;) {
      const left = cards.filter((c) => c.rarity === rarity && !pulled.includes(c));
      if (left.length) {
        pulled.push(left[Math.min(left.length - 1, Math.floor(random() * left.length))]);
        break;
      }
      const lower = RARITIES.indexOf(rarity) - 1;
      if (lower < 0) throw new Error('openPack: not enough cards for a pack');
      rarity = RARITIES[lower];
    }
  }
  return pulled;
}
