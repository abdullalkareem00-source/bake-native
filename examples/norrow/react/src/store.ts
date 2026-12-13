// The React version of ../src/store.tsrx: the same app state and timers, on a small external
// store instead of octane/signals. A signal here is { get, set, subscribe }; components read one
// with useSig (useSyncExternalStore), so a live tick renders the components that read the value
// (Octane binds the handles to the nodes and renders none). Every initial value is a constant:
// the baked first screen and the device's first render agree. Timers start on a user action,
// never at launch.
import { useSyncExternalStore } from 'react';
import { clock } from '../../src/data.js';

export interface Signal<T> {
  get(): T;
  set(next: T | ((prev: T) => T)): void;
  subscribe(listener: () => void): () => void;
}

function signal$<T>(initial: T): Signal<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next) {
      const v = typeof next === 'function' ? (next as (prev: T) => T)(value) : next;
      if (Object.is(v, value)) return;
      value = v;
      listeners.forEach((l) => l());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** A signal's value in a component: it renders again when the value changes. */
export function useSig<T>(s: Signal<T>): T {
  return useSyncExternalStore(s.subscribe, s.get, s.get);
}

// ── Refresh (the header's refresh button): the skeleton while it loads, then "Updated just now".
// There is no network here, so it always succeeds; Shop and Browse still show an error banner
// with "Try again" when refresh$ is 'error' (refreshFailed, for a host that wires a real fetch).
export const refresh$ = signal$<'idle' | 'loading' | 'error'>('idle');
export const updated$ = signal$<string>('Updated 5 min ago');
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
export function refreshNow() {
  if (refresh$.get() === 'loading') return;
  refresh$.set('loading');
  updated$.set('Updating…');
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refresh$.set('idle');
    updated$.set('Updated just now');
  }, 1200);
}
export function refreshFailed() {
  clearTimeout(refreshTimer);
  refresh$.set('error');
}

// ── The bag.
export type Product = {
  id: string;
  name: string;
  maker: string;
  cat: string;
  art: string;
  price: number;
  was: number;
  rating: string;
};
export type BagItem = { key: string; product: Product; variant: string; qty: number; gift: boolean };
export const bag$ = signal$<BagItem[]>([]);
export function addToBag(product: Product, variant: string, qty: number, gift: boolean) {
  bag$.set((b) => [...b, { key: product.id + ':' + variant + ':' + b.length, product, variant, qty, gift }]);
}
export function removeFromBag(key: string) {
  bag$.set((b) => b.filter((i) => i.key !== key));
  if (checkout$.get() === 'declined') checkout$.set('idle');
}
export const bagTotal = (b: BagItem[]) => b.reduce((s, i) => s + i.product.price * i.qty + (i.gift ? 4 : 0), 0);

// ── Checkout.
export const checkout$ = signal$<'idle' | 'paying' | 'declined'>('idle');
let payTimer: ReturnType<typeof setTimeout> | undefined;
/** The demo card's limit: a bag over it is declined (the error state), so it can be seen. */
export const CARD_LIMIT = 1500;
export function checkOut(total: number, done: () => void) {
  checkout$.set('paying');
  clearTimeout(payTimer);
  payTimer = setTimeout(() => {
    if (total > CARD_LIMIT) {
      checkout$.set('declined');
      return;
    }
    bag$.set([]);
    checkout$.set('idle');
    done();
  }, 1400);
}

// ── Live delivery tracking. The courier drives the route below; one tick (1 s) is 10 s of
// delivery time, so a delivery takes about two minutes to watch.
export const track$ = signal$<'idle' | 'locating' | 'live' | 'lost' | 'delivered'>('idle');
export const orderId$ = signal$<string>('4821');
export const eta$ = signal$<string>('18');
export const etaClock$ = signal$<string>('18:00');
export const away$ = signal$<string>('4.6 km away');
export const courierX$ = signal$<string>('40');
export const courierY$ = signal$<string>('128');
export const lastSeen$ = signal$<string>('');
// The steps' classes (Ordered, Packed, On the way, Delivered).
export const step1$ = signal$<string>('step done');
export const step2$ = signal$<string>('step done');
export const step3$ = signal$<string>('step now');
export const step4$ = signal$<string>('step');
export const STEPS = [step1$, step2$, step3$, step4$];

/** The route in the map's 320 x 160 box: shop (first point) to home (last point). */
export const ROUTE: [number, number][] = [
  [40, 128],
  [40, 96],
  [120, 96],
  [120, 56],
  [216, 56],
  [216, 32],
  [280, 32],
];
export const ROUTE_POINTS = ROUTE.map((p) => p.join(',')).join(' ');
const SEGS = ROUTE.slice(1).map((p, i) => Math.abs(p[0] - ROUTE[i][0]) + Math.abs(p[1] - ROUTE[i][1]));
const LENGTH = SEGS.reduce((a, b) => a + b, 0);
const TOTAL = 108; // ticks from pickup to the door (18 min)

function at(f: number): [number, number] {
  let d = f * LENGTH;
  for (let i = 0; i < SEGS.length; i++) {
    if (d <= SEGS[i]) {
      const a = ROUTE[i],
        b = ROUTE[i + 1],
        k = SEGS[i] ? d / SEGS[i] : 0;
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    }
    d -= SEGS[i];
  }
  return ROUTE[ROUTE.length - 1];
}

let tick = 0;
let lostFor = 0;
let timer: ReturnType<typeof setInterval> | undefined;
let locate: ReturnType<typeof setTimeout> | undefined;

function setSteps(n: number) {
  STEPS.forEach((s, i) => s.set(i < n ? 'step done' : i === n ? 'step now' : 'step'));
}

function show() {
  const left = (TOTAL - tick) * 10;
  const f = tick / TOTAL;
  const [x, y] = at(f);
  courierX$.set(x.toFixed(1));
  courierY$.set(y.toFixed(1));
  eta$.set(String(Math.max(1, Math.ceil(left / 60))));
  etaClock$.set(clock(left));
  away$.set((4.6 * (1 - f)).toFixed(1) + ' km away');
}

function step() {
  tick += 1;
  // The courier's signal drops for a moment on the way (the error state), then comes back.
  if (tick === 40 && lostFor === 0) {
    lostFor = 1;
    track$.set('lost');
    lastSeen$.set('Last seen 10 s ago');
    return;
  }
  if (track$.get() === 'lost') {
    lostFor += 1;
    lastSeen$.set('Last seen ' + lostFor * 10 + ' s ago');
    if (lostFor < 5) return;
    track$.set('live');
  }
  if (tick >= TOTAL) {
    clearInterval(timer);
    tick = TOTAL;
    show();
    setSteps(4);
    track$.set('delivered');
    away$.set('At your door');
    return;
  }
  show();
}

function go() {
  clearInterval(timer);
  timer = setInterval(step, 1000);
  setSteps(2);
  track$.set('live');
}

/** Start tracking an order (the "Track live" button, or a new order). Locating is the loading state. */
export function trackOrder(id?: string) {
  if (id) orderId$.set(id);
  clearInterval(timer);
  clearTimeout(locate);
  tick = 0;
  lostFor = 0;
  show();
  setSteps(2);
  track$.set('locating');
  locate = setTimeout(go, 1500);
}

/** "Refresh location" in the lost state: the courier is found again. */
export function relocate() {
  if (track$.get() !== 'lost') return;
  lostFor = 5;
  track$.set('live');
  show();
}

export function stopTracking() {
  clearInterval(timer);
  clearTimeout(locate);
  track$.set('idle');
}
