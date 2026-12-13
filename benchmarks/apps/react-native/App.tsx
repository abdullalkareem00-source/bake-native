import React, { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LegendList } from '@legendapp/list/react-native';
import Svg, { Polyline } from 'react-native-svg';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';
import { NorrowScreen } from './NorrowScreen';
// @ts-ignore untyped JS module
import { formatChange, formatPrice } from './data.js';
// @ts-ignore untyped JS module
import { animate, makeBall, move } from './motion.js';
import coinsData from './coins.json';

type Coin = {
  id: string;
  name: string;
  ticker: string;
  color: string;
  price: number;
  change24h: number;
  series: number[];
  flash?: number;
};

type Ball = {
  id: number;
  size: number;
  color: string;
  startX: number;
  startY: number;
  vx: number;
  vy: number;
};

type AppProps = {
  benchMode?: string;
  benchCount?: number | string;
  ballCount?: number | string;
};

const ROW_HEIGHT = 64;
const SPARK_W = 96;
const SPARK_H = 32;
const STAGE_W = 390;
const STAGE_H = 680;

// ---------------------------------------------------------------------------
// Per-coin external store for CoinList 20 Hz benchmark
// ---------------------------------------------------------------------------
const COINS: Coin[] = (coinsData.coins as Coin[]).map((c) => ({
  ...c,
  series: c.series.slice(),
}));

const coinVersions = new Int32Array(COINS.length);
const coinListeners = new Map<number, Set<() => void>>();

function subscribeCoin(index: number, listener: () => void): () => void {
  let set = coinListeners.get(index);
  if (!set) {
    set = new Set();
    coinListeners.set(index, set);
  }
  set.add(listener);
  return () => {
    const current = coinListeners.get(index);
    if (current) {
      current.delete(listener);
      if (current.size === 0) {
        coinListeners.delete(index);
      }
    }
  };
}

function getCoinVersion(index: number): number {
  return coinVersions[index];
}

function mutateCoin(index: number, d: number): void {
  const c = COINS[index];
  c.price *= 1 + d;
  c.change24h += d * 100;
  c.flash = d >= 0 ? 1 : -1;
  const nextSeries = c.series.slice(1);
  nextSeries.push(c.price);
  c.series = nextSeries;
  coinVersions[index] = (coinVersions[index] + 1) | 0;
  const listeners = coinListeners.get(index);
  if (listeners) {
    listeners.forEach((fn) => fn());
  }
}

function seriesToSvgPoints(series: number[], w = SPARK_W, h = SPARK_H): string {
  const n = series.length;
  if (n === 0) return '';
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < n; i++) {
    const v = series[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = max - min || 1;
  const denom = Math.max(1, n - 1);
  const pad = 1.5;
  const innerH = h - pad * 2;
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = ((w * i) / denom).toFixed(1);
    const y = (max === min ? h / 2 : pad + innerH - (innerH * (series[i] - min)) / span).toFixed(1);
    out += i === 0 ? `${x},${y}` : ` ${x},${y}`;
  }
  return out;
}

const CoinRow = memo(function CoinRow({ index }: { index: number }) {
  useSyncExternalStore(
    useCallback((cb: () => void) => subscribeCoin(index, cb), [index]),
    useCallback(() => getCoinVersion(index), [index])
  );

  const coin = COINS[index];
  const up = coin.change24h >= 0;
  const lineColor = up ? '#16a34a' : '#dc2626';
  const pillBg = up ? '#16a34a' : '#dc2626';
  const priceStyle =
    coin.flash && coin.flash > 0 ? styles.priceUp : coin.flash && coin.flash < 0 ? styles.priceDown : styles.price;

  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: coin.color }]}>
        <Text style={styles.iconText}>{coin.ticker[0]}</Text>
      </View>
      <View style={styles.names}>
        <Text numberOfLines={1} style={styles.name}>
          {coin.name}
        </Text>
        <Text numberOfLines={1} style={styles.ticker}>
          {coin.ticker}
        </Text>
      </View>
      <Svg width={SPARK_W} height={SPARK_H} viewBox={`0 0 ${SPARK_W} ${SPARK_H}`} style={styles.sparkBox}>
        <Polyline
          points={seriesToSvgPoints(coin.series)}
          fill="none"
          stroke={lineColor}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      <View style={styles.prices}>
        <Text numberOfLines={1} style={priceStyle}>
          {formatPrice(coin.price)}
        </Text>
        <View style={[styles.pillWrap, { backgroundColor: pillBg }]}>
          <Text numberOfLines={1} style={styles.pillText}>
            {formatChange(coin.change24h)}
          </Text>
        </View>
      </View>
    </View>
  );
});

const keyExtractor = (item: Coin) => item.id;
const getFixedItemSize = () => ROW_HEIGHT;
const renderCoinItem = ({ index }: { item: Coin; index: number }) => <CoinRow index={index} />;

function CoinListScreen() {
  useEffect(() => {
    // Match the seeded feed used by the other lists, including recycled rows.
    let seed = 20261204;
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const id = setInterval(() => {
      const shown = [...coinListeners.keys()];
      const count = Math.min(4, shown.length);
      for (let i = 0; i < count; i++) {
        const index = shown.splice(Math.floor(random() * shown.length), 1)[0];
        mutateCoin(index, (random() * 2 - 1) * 0.015);
      }
    }, 50);
    return () => clearInterval(id);
  }, []);

  return (
    <SafeAreaView style={styles.coinScreen} edges={['top']}>
      <StatusBar barStyle="dark-content" />
      <LegendList
        style={styles.list}
        data={COINS}
        renderItem={renderCoinItem}
        keyExtractor={keyExtractor}
        estimatedItemSize={ROW_HEIGHT}
        getFixedItemSize={getFixedItemSize}
        recycleItems
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
      />
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// Bouncing Balls — Declarative React useState rAF loop
// ---------------------------------------------------------------------------
function BallsDeclarativeScreen({ count }: { count: number }) {
  const [stageSize, setStageSize] = useState({ width: STAGE_W, height: STAGE_H });
  const balls = useMemo<Ball[]>(() => {
    const arr: Ball[] = new Array(count);
    for (let i = 0; i < count; i++) {
      arr[i] = makeBall(i);
    }
    return arr;
  }, [count]);

  const coordsRef = useRef<Float32Array>(new Float32Array(count * 2));
  if (coordsRef.current.length !== count * 2) {
    coordsRef.current = new Float32Array(count * 2);
  }
  useMemo(() => {
    const coords = coordsRef.current;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      coords[i * 2] = b.startX * (stageSize.width - b.size);
      coords[i * 2 + 1] = b.startY * (stageSize.height - b.size);
    }
  }, [balls, stageSize]);

  const [, setTick] = useState(0);
  const [rate, setRate] = useState<string>('—');
  const stageRef = useRef(stageSize);
  stageRef.current = stageSize;

  useEffect(() => {
    const coords = coordsRef.current;
    const stop = animate(
      (seconds: number) => {
        const { width, height } = stageRef.current;
        move(balls, width, height, seconds, (ball: Ball, x: number, y: number) => {
          coords[ball.id * 2] = x;
          coords[ball.id * 2 + 1] = y;
        });
        setTick((t) => (t + 1) | 0);
      },
      (fps: number) => {
        setRate(String(fps));
      }
    );
    return stop;
  }, [balls]);

  const coords = coordsRef.current;
  return (
    <SafeAreaView style={styles.ballsScreen}>
      <StatusBar barStyle="light-content" />
      <View
        style={styles.stage}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 0 && height > 0) setStageSize({ width, height });
        }}
      >
        {balls.map((b) => (
          <View
            key={b.id}
            style={[
              styles.ball,
              {
                width: b.size,
                height: b.size,
                borderRadius: b.size / 2,
                backgroundColor: b.color,
                transform: [
                  { translateX: coords[b.id * 2] },
                  { translateY: coords[b.id * 2 + 1] },
                ],
              },
            ]}
          />
        ))}
        <View style={styles.rateBadge}>
          <Text style={styles.rateText}>{rate} rAF/s</Text>
        </View>
      </View>
      <View style={styles.controlsBar}>
        <Text style={styles.ctrlBtn}>−100</Text>
        <Text style={styles.ctrlBtn}>−10</Text>
        <Text style={styles.ctrlCount}>{count}</Text>
        <Text style={styles.ctrlBtn}>+10</Text>
        <Text style={styles.ctrlBtn}>+100</Text>
      </View>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// Bouncing Balls — Reanimated UI-thread worklet loop (idiomatic RN animation)
// ---------------------------------------------------------------------------
function reflectWorklet(start: number, velocity: number, seconds: number, span: number): number {
  'worklet';
  if (span <= 0) return 0;
  const period = 2 * span;
  const phase = (((start * span + seconds * velocity) % period) + period) % period;
  return Math.min(phase, period - phase);
}

const ReanimatedBall = memo(function ReanimatedBall({
  ball,
  elapsed,
  stageW,
  stageH,
}: {
  ball: Ball;
  elapsed: SharedValue<number>;
  stageW: SharedValue<number>;
  stageH: SharedValue<number>;
}) {
  const animatedStyle = useAnimatedStyle(() => {
    'worklet';
    const t = elapsed.value;
    const x = reflectWorklet(ball.startX, ball.vx, t, stageW.value - ball.size);
    const y = reflectWorklet(ball.startY, ball.vy, t, stageH.value - ball.size);
    return {
      transform: [{ translateX: x }, { translateY: y }],
    };
  });

  return (
    <Animated.View
      collapsable={false}
      style={[
        styles.ball,
        {
          width: ball.size,
          height: ball.size,
          borderRadius: ball.size / 2,
          backgroundColor: ball.color,
        },
        animatedStyle,
      ]}
    />
  );
});

const RateBadge = memo(function RateBadge({
  subscribe,
}: {
  subscribe: (fn: (val: string) => void) => () => void;
}) {
  const [rate, setRate] = useState<string>('—');
  useEffect(() => subscribe(setRate), [subscribe]);
  return (
    <View style={styles.rateBadge}>
      <Text style={styles.rateText}>{rate} rAF/s</Text>
    </View>
  );
});

function BallsReanimatedScreen({ count }: { count: number }) {
  const stageW = useSharedValue(STAGE_W);
  const stageH = useSharedValue(STAGE_H);
  const elapsed = useSharedValue(0);
  const firstTsMs = useSharedValue(-1);
  const lastReportMs = useSharedValue(-1);
  const frames = useSharedValue(0);
  const rateListenerRef = useRef<((val: string) => void) | null>(null);

  const subscribeRate = useCallback((fn: (val: string) => void) => {
    rateListenerRef.current = fn;
    return () => {
      if (rateListenerRef.current === fn) rateListenerRef.current = null;
    };
  }, []);

  const reportRate = useCallback((val: string) => {
    rateListenerRef.current?.(val);
  }, []);

  const balls = useMemo<Ball[]>(() => {
    const arr: Ball[] = new Array(count);
    for (let i = 0; i < count; i++) {
      arr[i] = makeBall(i);
    }
    return arr;
  }, [count]);

  const onFrame = useCallback(
    (frameInfo: { timestamp: number }) => {
      'worklet';
      const now = frameInfo.timestamp;
      if (firstTsMs.value < 0) {
        firstTsMs.value = now;
        lastReportMs.value = now;
        frames.value = 0;
        elapsed.value = 0;
        return;
      }
      elapsed.value = (now - firstTsMs.value) / 1000;
      frames.value += 1;
      const dt = now - lastReportMs.value;
      if (dt >= 1000) {
        const fps = Math.round((1000 * frames.value) / dt);
        frames.value = 0;
        lastReportMs.value = now;
        scheduleOnRN(reportRate, String(fps));
      }
    },
    [elapsed, firstTsMs, frames, lastReportMs, reportRate],
  );

  useFrameCallback(onFrame);

  return (
    <SafeAreaView style={styles.ballsScreen}>
      <StatusBar barStyle="light-content" />
      <View
        style={styles.stage}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 0 && height > 0) {
            stageW.value = width;
            stageH.value = height;
          }
        }}
      >
        {balls.map((b) => (
          <ReanimatedBall key={b.id} ball={b} elapsed={elapsed} stageW={stageW} stageH={stageH} />
        ))}
        <RateBadge subscribe={subscribeRate} />
      </View>
      <View style={styles.controlsBar}>
        <Text style={styles.ctrlBtn}>−100</Text>
        <Text style={styles.ctrlBtn}>−10</Text>
        <Text style={styles.ctrlCount}>{count}</Text>
        <Text style={styles.ctrlBtn}>+10</Text>
        <Text style={styles.ctrlBtn}>+100</Text>
      </View>
    </SafeAreaView>
  );
}

export default function App(props: AppProps) {
  const mode = props.benchMode ?? 'coinlist';
  const rawCount = props.benchCount ?? props.ballCount ?? '100';
  const parsedCount = typeof rawCount === 'number' ? rawCount : parseInt(String(rawCount), 10);
  const count = Number.isFinite(parsedCount) && parsedCount > 0 ? parsedCount : 100;

  let content: React.ReactElement;
  if (mode === 'balls-ref' || mode === 'balls' || mode === 'balls-reanimated') {
    content = <BallsReanimatedScreen count={count} />;
  } else if (mode === 'balls-declarative' || mode === 'balls-native') {
    content = <BallsDeclarativeScreen count={count} />;
  } else if (
    mode === 'norrow' ||
    mode === 'cold-norrow' ||
    mode === 'cold_norrow' ||
    mode === 'first-interaction' ||
    mode === 'first_interaction'
  ) {
    content = <NorrowScreen />;
  } else {
    content = <CoinListScreen />;
  }

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      {content}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  coinScreen: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  list: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ROW_HEIGHT,
    paddingHorizontal: 16,
    gap: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 0.5,
    borderBottomColor: '#e5e5ea',
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ffffff',
  },
  names: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000000',
  },
  ticker: {
    marginTop: 2,
    fontSize: 13,
    color: '#8e8e93',
  },
  sparkBox: {
    width: SPARK_W,
    height: SPARK_H,
    flexShrink: 0,
  },
  prices: {
    width: 104,
    alignItems: 'flex-end',
    gap: 4,
  },
  price: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000000',
  },
  priceUp: {
    fontSize: 16,
    fontWeight: '600',
    color: '#16a34a',
  },
  priceDown: {
    fontSize: 16,
    fontWeight: '600',
    color: '#dc2626',
  },
  pillWrap: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#ffffff',
  },
  ballsScreen: {
    flex: 1,
    backgroundColor: '#0b0e10',
  },
  stage: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
    backgroundColor: '#0b0e10',
    position: 'relative',
  },
  controlsBar: {
    height: 48,
    backgroundColor: '#14191d',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  ctrlBtn: {
    backgroundColor: '#20272b',
    color: '#ffffff',
    fontSize: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 4,
    overflow: 'hidden',
  },
  ctrlCount: {
    minWidth: 44,
    color: '#ffffff',
    fontSize: 16,
    textAlign: 'center',
  },
  ball: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  rateBadge: {
    position: 'absolute',
    left: 8,
    top: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 4,
    backgroundColor: '#14191d',
  },
  rateText: {
    color: '#8ae5af',
    fontSize: 13,
    fontWeight: '600',
  },
});
