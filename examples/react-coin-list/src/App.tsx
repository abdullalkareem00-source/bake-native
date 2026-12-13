import { useEffect } from 'react';
import { List } from '@bake-native/react';
import { makeCoins } from '../../showcase/src/data.js';
import { LiveRow } from './LiveRow';
import { makeQuotes, type Coin } from './quotes';
import './styles.css';

// React 5,000-coin virtualized list: View and Text rows with SVG sparklines in a recycled List.

/** The showcase's icon colour, hsl(hue, 60%, 45%), as hex (a native style takes hex, rgb() or rgba()). */
function iconColor(hue: number) {
  const s = 0.6,
    l = 0.45;
  const a = s * Math.min(l, 1 - l);
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
      .toString(16)
      .padStart(2, '0');
  };
  return '#' + channel(0) + channel(8) + channel(4);
}

const coins: Coin[] = makeCoins(5000).map(
  (c: { id: number; name: string; ticker: string; price: number; change: number; series: number[]; hue: number }) => ({
    id: 'c' + c.id,
    name: c.name,
    ticker: c.ticker,
    price: c.price,
    change24h: c.change,
    series: c.series,
    color: iconColor(c.hue),
    flash: 0,
  }),
);
const quotes = makeQuotes(coins);

const keyExtractor = (coin: Coin) => coin.id;
const renderItem = ({ item }: { item: Coin }) => <LiveRow id={item.id} quotes={quotes} />;

export default function App() {
  // Quotes start after the first screen is up: the baked first frame is the generated data.
  useEffect(() => quotes.start(), []);
  return (
    <List
      data={coins}
      recycleItems
      itemHeight={64}
      initialCount={24}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
    />
  );
}
