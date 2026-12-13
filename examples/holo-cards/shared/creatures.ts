import { openPack, type Rarity } from './packs';

// The Refraction Reef set: twelve original creatures, their names, affinities and techniques
// made for this example.

export type Affinity = 'ember' | 'tide' | 'grove' | 'volt' | 'umbra' | 'prism';
export type { Rarity };
export type Technique = { name: string; cost: number; damage: string; text: string };
export type Creature = {
  id: string;
  number: number;
  name: string;
  affinity: Affinity;
  rarity: Rarity;
  hp: number;
  kind: string;
  techniques: [Technique, Technique];
  weak: Affinity;
  resist: Affinity | null;
};

export const SET = 'Refraction Reef';

/** Each affinity's colors: `color` frames the card, `ink` draws on its light stock, `light` and
 *  `glow` back the illustration window. */
export const AFFINITY: Record<Affinity, { label: string; color: string; ink: string; light: string; glow: string }> = {
  ember: { label: 'Ember', color: '#ff8a4c', ink: '#b83f16', light: '#ffe2cf', glow: '#ffb48a' },
  tide: { label: 'Tide', color: '#4cb4ff', ink: '#1a64a6', light: '#d6edff', glow: '#8fd0ff' },
  grove: { label: 'Grove', color: '#5fd07e', ink: '#257a3e', light: '#d9f6e0', glow: '#98e6ae' },
  volt: { label: 'Volt', color: '#ffcf2e', ink: '#8a6a00', light: '#fff4c2', glow: '#ffe27a' },
  umbra: { label: 'Umbra', color: '#a77dff', ink: '#5b33b8', light: '#ebe1ff', glow: '#c8adff' },
  prism: { label: 'Prism', color: '#ff8fd6', ink: '#b0307f', light: '#ffe3f5', glow: '#ffb8e6' },
};

export const RARITY: Record<Rarity, { label: string; bars: number }> = {
  common: { label: 'Common', bars: 1 },
  rare: { label: 'Rare', bars: 2 },
  secret: { label: 'Secret rare', bars: 3 },
};

const t = (name: string, cost: number, damage: string, text: string): Technique => ({ name, cost, damage, text });

export const CREATURES: Creature[] = [
  {
    id: 'helix',
    number: 1,
    name: 'Helix',
    affinity: 'prism',
    rarity: 'rare',
    hp: 110,
    kind: 'Ribbon wyrm',
    techniques: [
      t('Twist Light', 1, '20', 'Look at the top card of your deck.'),
      t('Diffraction Coil', 3, '90', 'Split the damage between two foes.'),
    ],
    weak: 'umbra',
    resist: 'volt',
  },
  {
    id: 'vesper',
    number: 2,
    name: 'Vesper',
    affinity: 'umbra',
    rarity: 'secret',
    hp: 130,
    kind: 'Afterglow wyrm',
    techniques: [
      t('Dusk Loop', 2, '40', 'The foe cannot swap out next turn.'),
      t('Afterglow', 3, '120', 'Vesper rests during your next turn.'),
    ],
    weak: 'prism',
    resist: 'ember',
  },
  {
    id: 'tidal',
    number: 3,
    name: 'Tidal',
    affinity: 'tide',
    rarity: 'rare',
    hp: 120,
    kind: 'Current wyrm',
    techniques: [
      t('Undertow', 2, '30', 'Send the foe to the back row.'),
      t('Refraction Surge', 3, '100', 'Heal 20 from Tidal.'),
    ],
    weak: 'volt',
    resist: 'ember',
  },
  {
    id: 'kilnmouse',
    number: 4,
    name: 'Kilnmouse',
    affinity: 'ember',
    rarity: 'common',
    hp: 60,
    kind: 'Hearth rodent',
    techniques: [
      t('Ember Nibble', 1, '10', 'If the foe is scorched, 20 more.'),
      t('Tail Glow', 2, '30', 'The foe is now scorched.'),
    ],
    weak: 'tide',
    resist: null,
  },
  {
    id: 'brinelet',
    number: 5,
    name: 'Brinelet',
    affinity: 'tide',
    rarity: 'common',
    hp: 50,
    kind: 'Lantern drifter',
    techniques: [t('Sting Pulse', 1, '10', 'The foe is now dazed.'), t('Brine Bloom', 2, '30', '')],
    weak: 'volt',
    resist: null,
  },
  {
    id: 'lichenmoth',
    number: 6,
    name: 'Lichenmoth',
    affinity: 'grove',
    rarity: 'common',
    hp: 60,
    kind: 'Bark moth',
    techniques: [t('Spore Veil', 1, '', 'Prevent all damage to Lichenmoth next turn.'), t('Wing Flick', 2, '30', '')],
    weak: 'ember',
    resist: 'tide',
  },
  {
    id: 'coilsnail',
    number: 7,
    name: 'Coilsnail',
    affinity: 'volt',
    rarity: 'common',
    hp: 60,
    kind: 'Copper snail',
    techniques: [t('Static Trail', 1, '10', ''), t('Shell Discharge', 2, '40', 'Coilsnail takes 10 damage too.')],
    weak: 'grove',
    resist: null,
  },
  {
    id: 'duskray',
    number: 8,
    name: 'Duskray',
    affinity: 'umbra',
    rarity: 'common',
    hp: 70,
    kind: 'Night glider',
    techniques: [t('Star Drift', 1, '', "Look at the foe's hand."), t('Shadow Glide', 2, '40', '')],
    weak: 'prism',
    resist: 'grove',
  },
  {
    id: 'quillbloom',
    number: 9,
    name: 'Quillbloom',
    affinity: 'grove',
    rarity: 'common',
    hp: 60,
    kind: 'Needle bud',
    techniques: [t('Prickle', 1, '20', ''), t('Petal Volley', 2, '20×', '20 for each Grove creature you have out.')],
    weak: 'ember',
    resist: null,
  },
  {
    id: 'glimmerkoi',
    number: 10,
    name: 'Glimmerkoi',
    affinity: 'tide',
    rarity: 'rare',
    hp: 90,
    kind: 'Mirror carp',
    techniques: [t('Scale Flash', 1, '20', "The foe's next technique does 20 less."), t('Mirror Wake', 3, '80', '')],
    weak: 'volt',
    resist: 'ember',
  },
  {
    id: 'voltigrue',
    number: 11,
    name: 'Voltigrue',
    affinity: 'volt',
    rarity: 'rare',
    hp: 100,
    kind: 'Storm crane',
    techniques: [t('Crest Spark', 1, '20', ''), t('Thunderstep', 3, '90', 'Discard a charge from Voltigrue.')],
    weak: 'grove',
    resist: 'tide',
  },
  {
    id: 'pyraxis',
    number: 12,
    name: 'Pyraxis',
    affinity: 'ember',
    rarity: 'secret',
    hp: 140,
    kind: 'Comet serpent',
    techniques: [
      t('Orbit Flare', 2, '50', 'Every foe in the back row takes 10.'),
      t('Perihelion', 4, '160', 'Pyraxis cannot use this next turn.'),
    ],
    weak: 'tide',
    resist: 'grove',
  },
];

const byId = new Map(CREATURES.map((c) => [c.id, c]));

/** The first pack: fixed, so a first render and a first opening never depend on a roll (one
 *  card of each rarity among them). Later packs are drawn when they open. */
const STARTER = ['helix', 'vesper', 'kilnmouse', 'lichenmoth', 'tidal'].map((id) => byId.get(id)!);

type Binder = { cards: Creature[]; seen: ReadonlySet<string> };

export function createBinder(): Binder {
  return { cards: STARTER, seen: new Set<string>() };
}

export function drawForBinder(binder: Binder, random: () => number): Binder {
  const cards = binder.seen.size ? openPack(CREATURES, random) : STARTER;
  return { cards, seen: new Set([...binder.seen, ...cards.map((c) => c.id)]) };
}
