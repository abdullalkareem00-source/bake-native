import { memo, useCallback, useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from '@bake-native/react';
import { chart, formatChange, formatPrice } from '../../showcase/src/data.js';
import type { Quotes } from './quotes';

// The benchmark's CoinRow (benchmarks/crypto-list/react-bakenative/CoinRow.jsx) with live quotes:
// the row reads its coin from the quote store and renders again only when that coin's quote
// changes. A rise flashes the price green, a fall red (styles.css: .price.up / .price.down, and
// the transition back), and the sparkline gains the new point.

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  letter: { fontSize: 15 },
  name: { fontSize: 16 },
  ticker: { fontSize: 13 },
  price: { fontSize: 16 },
  pill: { fontSize: 12 },
});

const PRICE = ['price down', 'price', 'price up'];

export const LiveRow = memo(function LiveRow({ id, quotes }: { id: string; quotes: Quotes }) {
  const subscribe = useCallback((listener: () => void) => quotes.subscribe(id, listener), [id, quotes]);
  const version = useCallback(() => quotes.version(id), [id, quotes]);
  useSyncExternalStore(subscribe, version, version);
  const coin = quotes.get(id);
  const { pts, last } = chart(coin.series);
  const color = coin.change24h >= 0 ? '#16a34a' : '#dc2626';
  return (
    <View className="row" style={styles.row}>
      <View className="icon" style={{ backgroundColor: coin.color }}>
        <Text style={styles.letter}>{coin.ticker[0]}</Text>
      </View>
      <View className="names">
        <Text className="name" style={styles.name}>
          {coin.name}
        </Text>
        <Text className="ticker" style={styles.ticker}>
          {coin.ticker}
        </Text>
      </View>
      <View className="chart">
        <svg width="96" height="32" viewBox="0 0 96 32" fill="none">
          <polyline points={pts} stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
        <View
          className="dot"
          style={{ position: 'absolute', left: last[0] - 3, top: last[1] - 3, backgroundColor: color }}
        />
      </View>
      <View className="prices">
        <Text className={PRICE[coin.flash + 1]} style={styles.price}>
          {formatPrice(coin.price)}
        </Text>
        <Text className="pill" style={[styles.pill, { backgroundColor: color }]}>
          {formatChange(coin.change24h)}
        </Text>
      </View>
    </View>
  );
});
