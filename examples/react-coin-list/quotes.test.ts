import assert from 'node:assert/strict';
import { onTestFinished, test, vi } from 'vitest';
import { makeQuotes, QUOTE_INTERVAL } from './src/quotes.ts';

// The live prices of the React coin list (src/quotes.ts): only rows on screen (subscribed) get
// quotes, the same seed gives the same quotes, and each quote moves the price, the 24h change and
// the sparkline's last point together.

const coins = (n = 40) =>
  Array.from({ length: n }, (_, i) => ({
    id: 'c' + i,
    name: 'Coin ' + i,
    ticker: 'C' + i,
    price: 100 + i,
    change24h: 0,
    series: Array.from({ length: 8 }, (_, j) => 100 + i + j),
    color: '#000',
    flash: 0,
  }));
const show = (quotes, ids) => ids.map((id) => quotes.subscribe(id, () => {}));

test('no quotes before a row is on screen', () => {
  const quotes = makeQuotes(coins());
  assert.deepEqual(quotes.round(), []);
});

test('a round quotes a tenth of the rows on screen (at least one), and only those', () => {
  const list = coins();
  const quotes = makeQuotes(list);
  const shown = list.slice(5, 25).map((c) => c.id);
  show(quotes, shown);
  for (let i = 0; i < 50; i++) {
    const picked = quotes.round();
    assert.equal(picked.length, 2);
    assert.equal(new Set(picked.map((c) => c.id)).size, 2);
    for (const coin of picked) assert.ok(shown.includes(coin.id), `${coin.id} is not on screen`);
  }
  const few = makeQuotes(coins());
  show(few, ['c0', 'c1']);
  assert.equal(few.round().length, 1);
});

test('a row that leaves the screen gets no more quotes', () => {
  const list = coins();
  const quotes = makeQuotes(list);
  const [stopA] = show(quotes, ['c1']);
  show(quotes, ['c2']);
  stopA();
  for (let i = 0; i < 20; i++)
    assert.deepEqual(
      quotes.round().map((c) => c.id),
      ['c2'],
    );
  assert.equal(quotes.version('c1'), 0);
});

test('the same seed gives the same quotes', () => {
  const run = (seed) => {
    const list = coins();
    const quotes = makeQuotes(list, seed);
    show(
      quotes,
      list.map((c) => c.id),
    );
    return Array.from({ length: 10 }, () => quotes.round().map((c) => `${c.id}:${c.price.toFixed(6)}`)).join('|');
  };
  assert.equal(run(7), run(7));
  assert.notEqual(run(7), run(8));
});

test('a quote moves the price by at most 1.5%, the 24h change with it, and ends the sparkline at the new price', () => {
  const list = coins();
  const quotes = makeQuotes(list);
  show(
    quotes,
    list.map((c) => c.id),
  );
  for (let i = 0; i < 30; i++) {
    const before = new Map(list.map((c) => [c.id, { price: c.price, change: c.change24h, series: c.series }]));
    for (const coin of quotes.round()) {
      const was = before.get(coin.id);
      const move = coin.price / was.price - 1;
      assert.ok(Math.abs(move) <= 0.015 + 1e-12, `${coin.id} moved ${move}`);
      assert.ok(Math.abs(coin.change24h - was.change - move * 100) < 1e-9);
      assert.equal(coin.series.length, was.series.length);
      assert.deepEqual(coin.series.slice(0, -1), was.series.slice(1));
      assert.equal(coin.series.at(-1), coin.price);
      assert.equal(coin.flash, move >= 0 ? 1 : -1);
      assert.notEqual(quotes.version(coin.id), 0);
    }
  }
});

test('a quote renders only its own row; the flash ends after the quote', async () => {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const list = coins(20);
  const quotes = makeQuotes(list);
  const renders = new Map();
  for (const c of list) quotes.subscribe(c.id, () => renders.set(c.id, (renders.get(c.id) ?? 0) + 1));
  const stop = quotes.start();
  assert.equal(renders.size, 0, 'nothing before the first interval');
  vi.advanceTimersByTime(QUOTE_INTERVAL);
  const quoted = [...renders.keys()];
  assert.equal(quoted.length, 2);
  for (const id of quoted) assert.notEqual(quotes.get(id).flash, 0);
  vi.advanceTimersByTime(QUOTE_INTERVAL - 1);
  for (const id of quoted) assert.equal(quotes.get(id).flash, 0, `${id}: the flash ended`);
  stop();
  const seen = new Map(renders);
  vi.advanceTimersByTime(QUOTE_INTERVAL * 5);
  assert.deepEqual(renders, seen, 'no quotes after stop');
});
