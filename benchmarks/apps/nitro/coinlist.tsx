import { memo, useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { BenchChart as BenchChartHybrid } from 'app-benchchart';
import {
  List,
  ListDataSource,
  processColor,
  registerView,
  Text,
  useSafeAreaInsets,
  View,
  viewPropsSetters,
  type ColorValue,
  type ListItem,
  type ListRenderers,
  type SharedViewProps,
} from 'nitro-ui-renderer';
import coinsFile from './coins.json';
import { formatChange, formatPrice } from './data.js';

type BenchChartProps = Omit<SharedViewProps, 'children'> & {
  points: number[];
  lineColor: ColorValue;
};

declare module 'nitro-ui-renderer' {
  interface ViewDefinitionMap {
    BenchChart: { view: BenchChartHybrid; props: BenchChartProps };
  }
}

const Sparkline = registerView(
  'BenchChart',
  () => new BenchChartHybrid(),
  {
    ...viewPropsSetters,
    points: (view, value) => {
      view.points = value;
    },
    lineColor: (view, value) => {
      view.lineColor = processColor(value);
    },
  },
);

type Coin = {
  id: string;
  name: string;
  ticker: string;
  color: string;
  price: number;
  change24h: number;
  series: number[];
  points: number[];
  flash: number;
};

function seriesPoints(series: number[], w = 96, h = 32): number[] {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < series.length; i++) {
    const v = series[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = max - min || 1;
  const n = series.length;
  const denom = Math.max(1, n - 1);
  const pts = new Array<number>(n * 2);
  for (let i = 0; i < n; i++) {
    pts[i * 2] = (w * i) / denom;
    pts[i * 2 + 1] = max === min ? h / 2 : h - (h * (series[i] - min)) / span;
  }
  return pts;
}

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Listener = () => void;

function makeQuotes(coins: Coin[], seed = 20261204) {
  const byId = new Map(coins.map(c => [c.id, c]));
  const listeners = new Map<string, Set<Listener>>();
  const versions = new Map<string, number>();
  const random = seeded(seed);

  const bump = (id: string) => {
    versions.set(id, (versions.get(id) ?? 0) + 1);
    const set = listeners.get(id);
    if (set) {
      for (const listener of set) listener();
    }
  };

  function tickVisible4() {
    const shown = [...listeners.keys()];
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
      const nextSeries = coin.series.slice(1);
      nextSeries.push(coin.price);
      coin.series = nextSeries;
      coin.points = seriesPoints(nextSeries);
      coin.flash = move >= 0 ? 1 : -1;
      bump(id);
    }
  }

  return {
    get: (id: string) => byId.get(id)!,
    subscribe(id: string, listener: Listener) {
      let set = listeners.get(id);
      if (!set) {
        set = new Set();
        listeners.set(id, set);
      }
      set.add(listener);
      return () => {
        set!.delete(listener);
        if (set!.size === 0) listeners.delete(id);
      };
    },
    version: (id: string) => versions.get(id) ?? 0,
    start() {
      const timer = setInterval(tickVisible4, 50);
      return () => clearInterval(timer);
    },
  };
}

const rawCoins = (coinsFile as { coins: Array<Omit<Coin, 'points' | 'flash'>> }).coins;
const COINS: Coin[] = rawCoins.map(c => ({
  ...c,
  series: [...c.series],
  points: seriesPoints(c.series),
  flash: 0,
}));
const QUOTES = makeQuotes(COINS);

type RowTypes = {
  coin: { id: string };
};

const DATA_SOURCE = new ListDataSource<RowTypes>({
  isContentEqualByType: {
    coin: (a, b) => a.data.id === b.data.id,
  },
});

const INITIAL_ITEMS: ListItem<RowTypes, 'coin'>[] = COINS.map(c => ({
  key: c.id,
  type: 'coin',
  data: { id: c.id },
  height: 64,
}));
DATA_SOURCE.replaceData(INITIAL_ITEMS, false);

const CoinRow = memo(function CoinRow({ id }: { id: string }) {
  const subscribe = useCallback((listener: Listener) => QUOTES.subscribe(id, listener), [id]);
  const getSnapshot = useCallback(() => QUOTES.version(id), [id]);
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const coin = QUOTES.get(id);
  const color = coin.change24h >= 0 ? '#16a34a' : '#dc2626';
  const priceColor = coin.flash > 0 ? '#16a34a' : coin.flash < 0 ? '#dc2626' : '#000000';

  return (
    <View
      layout={{
        flexDirection: 'row',
        alignItems: 'center',
        height: 64,
        paddingHorizontal: 16,
        gap: 12,
      }}
      style={{ background: '#ffffff' }}
    >
      <View
        layout={{
          width: 32,
          height: 32,
          flexShrink: 0,
          alignItems: 'center',
          justifyContent: 'center',
        }}
        style={{ background: coin.color, cornerRadius: 16 }}
      >
        <Text color="#ffffff" fontSize={15} fontWeight="semibold">
          {coin.ticker[0]}
        </Text>
      </View>

      <View layout={{ flex: 1, minWidth: 0 }}>
        <Text color="#000000" fontSize={16} fontWeight="semibold" numberOfLines={1}>
          {coin.name}
        </Text>
        <Text color="#8e8e93" fontSize={13} layout={{ marginTop: 2 }} numberOfLines={1}>
          {coin.ticker}
        </Text>
      </View>

      <Sparkline
        layout={{ width: 96, height: 32, flexShrink: 0 }}
        points={coin.points}
        lineColor={color}
      />

      <View
        layout={{
          width: 104,
          flexShrink: 0,
          alignItems: 'flex-end',
          gap: 4,
        }}
      >
        <Text color={priceColor} fontSize={16} fontWeight="semibold" numberOfLines={1}>
          {formatPrice(coin.price)}
        </Text>
        <Text
          color="#ffffff"
          fontSize={12}
          fontWeight="semibold"
          layout={{ paddingHorizontal: 6, paddingVertical: 2 }}
          style={{ background: color, cornerRadius: 4 }}
        >
          {formatChange(coin.change24h)}
        </Text>
      </View>

      <View
        layout={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: 0.5,
        }}
        style={{ background: '#e5e5ea' }}
      />
    </View>
  );
});

export function App() {
  const insets = useSafeAreaInsets();
  useEffect(() => QUOTES.start(), []);
  const renderers = useMemo<ListRenderers<RowTypes>>(
    () => ({
      coin: ({ item }) => <CoinRow id={item.data.id} />,
    }),
    [],
  );

  return (
    <View layout={{ flex: 1, paddingTop: insets.top }} style={{ background: '#ffffff' }}>
      <List
        dataSource={DATA_SOURCE}
        renderers={renderers}
        estimatedItemSize={64}
        contentPadding={{ top: 0, bottom: insets.bottom }}
      />
    </View>
  );
}
