// Norrow's catalog: 3,000 products from a seeded generator (no network, no clock, no randomness),
// so the first screen bakes the same at build time as it renders on the device. Prices are
// formatted by hand: Hermes on Android and Windows has no Intl.

import { CATALOG } from './catalog.js';

export const CATEGORIES = [
  { id: 'home', label: 'Home', art: 'lamp' },
  { id: 'wear', label: 'Wear', art: 'tote' },
  { id: 'tech', label: 'Tech', art: 'headphones' },
  { id: 'outdoor', label: 'Outdoor', art: 'backpack' },
];

const KINDS = [
  { art: 'mug', noun: 'mug', cat: 'home', base: 24 },
  { art: 'lamp', noun: 'desk lamp', cat: 'home', base: 89 },
  { art: 'chair', noun: 'stool', cat: 'home', base: 140 },
  { art: 'plant', noun: 'planter', cat: 'home', base: 36 },
  { art: 'candle', noun: 'candle', cat: 'home', base: 28 },
  { art: 'tote', noun: 'tote', cat: 'wear', base: 42 },
  { art: 'sneaker', noun: 'sneaker', cat: 'wear', base: 120 },
  { art: 'glasses', noun: 'sunglasses', cat: 'wear', base: 95 },
  { art: 'headphones', noun: 'headphones', cat: 'tech', base: 180 },
  { art: 'watch', noun: 'watch', cat: 'tech', base: 220 },
  { art: 'backpack', noun: 'backpack', cat: 'outdoor', base: 110 },
  { art: 'bottle', noun: 'bottle', cat: 'outdoor', base: 32 },
];
const ADJ = [
  'Everyday',
  'Studio',
  'Field',
  'Classic',
  'Weekend',
  'Travel',
  'Compact',
  'Heritage',
  'Soft',
  'Utility',
  'Linen',
  'Stoneware',
];
const MAKERS = ['Halden & Co', 'Pell Studio', 'Ashby Goods', 'Verne Supply', 'Oakline', 'Tamsin Works'];
export const VARIANTS = ['Black', 'Stone', 'Oat', 'Charcoal'];

export function makeProducts(n = 3000) {
  let seed = 7741;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const out = [];
  for (let i = 0; i < n; i++) {
    const k = KINDS[(i * 7 + Math.floor(rnd() * 3)) % KINDS.length];
    const adj = ADJ[Math.floor(rnd() * ADJ.length)];
    const price = Math.round(k.base * (0.7 + rnd() * 0.8));
    const sale = rnd() < 0.12;
    out.push({
      id: 'p' + i,
      name: adj + ' ' + k.noun,
      maker: MAKERS[Math.floor(rnd() * MAKERS.length)],
      cat: k.cat,
      art: k.art,
      price: sale ? Math.round(price * 0.8) : price,
      was: sale ? price : 0,
      rating: (4 + Math.round(rnd() * 9) / 10).toFixed(1),
    });
  }
  return out;
}

export const PRODUCTS = CATALOG.length ? CATALOG : makeProducts(3000);
/** Home's "Popular this week": a fixed pick, one per kind. */
export const POPULAR = ['mug', 'sneaker', 'headphones', 'lamp', 'tote', 'watch'].map((art) =>
  PRODUCTS.find((p) => p.art === art),
);

/** $1,240 (whole dollars; grouping by hand). */
export function money(n) {
  return '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function groupN(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Seconds as m:ss. */
export function clock(s) {
  const t = Math.max(0, Math.round(s));
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
}

// Past orders (Orders screen).
export const PAST_ORDERS = [
  { id: '4790', when: 'Delivered Nov 18', items: 2, total: 156, art: 'sneaker' },
  { id: '4733', when: 'Delivered Nov 02', items: 1, total: 28, art: 'candle' },
  { id: '4651', when: 'Delivered Bake 21', items: 3, total: 241, art: 'headphones' },
];
