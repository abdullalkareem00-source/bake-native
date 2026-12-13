import assert from 'node:assert/strict';

import { test } from 'vitest';
import { ODDS, PACK_SIZE, openPack, rarityAt, type Rarity } from '../shared/packs.ts';

// The packs shared by both Holo Cards examples: five different cards, the odds of each slot,
// and the same pack for the same random source.

const cards: Array<{ id: string; rarity: Rarity }> = [
  ...Array.from({ length: 6 }, (_, i) => ({ id: 'c' + i, rarity: 'common' as const })),
  ...Array.from({ length: 4 }, (_, i) => ({ id: 'r' + i, rarity: 'rare' as const })),
  ...Array.from({ length: 2 }, (_, i) => ({ id: 's' + i, rarity: 'secret' as const })),
];

// A seeded generator (mulberry32), so the counts below are the same on every run.
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('the odds of each slot add up to 1; the last slot is rare or better more often', () => {
  for (const odds of Object.values(ODDS)) assert.ok(Math.abs(odds.common + odds.rare + odds.secret - 1) < 1e-9);
  assert.ok(ODDS.last.rare + ODDS.last.secret > ODDS.slot.rare + ODDS.slot.secret);
  assert.equal(rarityAt(ODDS.slot, 0), 'common');
  assert.equal(rarityAt(ODDS.slot, 0.75), 'rare');
  assert.equal(rarityAt(ODDS.slot, 0.9999), 'secret');
});

test('a pack is five different cards, drawn with the slot odds', () => {
  const random = seeded(7);
  const packs = 20000;
  const counts = Array.from({ length: PACK_SIZE }, () => ({ common: 0, rare: 0, secret: 0 }));
  for (let p = 0; p < packs; p++) {
    const pack = openPack(cards, random);
    assert.equal(pack.length, PACK_SIZE);
    assert.equal(new Set(pack).size, PACK_SIZE, 'no card twice in a pack');
    pack.forEach((card, slot) => counts[slot][card.rarity]++);
  }
  // Slots 1 to 4 (rarer cards can run out within a pack, which moves a few draws down).
  for (const slot of counts.slice(0, -1)) {
    assert.ok(Math.abs(slot.rare / packs - ODDS.slot.rare) < 0.02, JSON.stringify(slot));
    assert.ok(Math.abs(slot.secret / packs - ODDS.slot.secret) < 0.01, JSON.stringify(slot));
  }
  const last = counts[PACK_SIZE - 1];
  assert.ok((last.rare + last.secret) / packs > 0.55, JSON.stringify(last));
  assert.ok(last.secret / packs > 0.1, JSON.stringify(last));
});

test('the same random source opens the same pack', () => {
  assert.deepEqual(
    openPack(cards, seeded(3)).map((c) => c.id),
    openPack(cards, seeded(3)).map((c) => c.id),
  );
});
