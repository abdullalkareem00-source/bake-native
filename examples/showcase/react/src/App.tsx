import { useCallback, useEffect, useState } from 'react';
import { List } from '@bake-native/react';
import { makeCoins, tick, formatPrice, formatChange, chart } from '../../src/data.js';
import '../../src/styles.css';

// The React version of examples/showcase (src/App.tsrx), on the same data and stylesheet.
// Markets: 5,000 coins in a List, 40 of them ticking every 100 ms (price chips flash, charts
// scroll, rings pulse); Motion: gradients and native transitions and keyframes. Every animation
// runs in Core Animation on native (no JS frames).
type Coin = {
  id: number;
  name: string;
  ticker: string;
  price: number;
  change: number;
  series: number[];
  hue: number;
  tick: number;
  up: boolean;
};
const COINS: Coin[] = makeCoins(5000);
const HOLDINGS = [0, 7, 42, 99, 314];
let K = 0;

function Row({ coin: c, k }: { coin: Coin; k: number }) {
  const { pts, last } = chart(c.series);
  const color = c.change >= 0 ? '#22c55e' : '#f43f5e';
  const flashing = c.tick === k && k > 0;
  return (
    <div className="row">
      <div className="icon" style={{ backgroundColor: 'hsl(' + c.hue + ', 60%, 45%)' }}>
        <span className="letter">{c.ticker[0]}</span>
      </div>
      <div className="names">
        <p className="name">{c.name}</p>
        <p className="ticker">{c.ticker}</p>
      </div>
      <div className="chart">
        <svg className="line" width="96" height="32" viewBox="0 0 96 32" fill="none">
          <polyline points={pts} stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
        <div
          className="ring"
          style={{ left: last[0] - 9 + 'px', top: last[1] - 9 + 'px', backgroundColor: color }}
        ></div>
        <div
          className="dot"
          style={{ left: last[0] - 3 + 'px', top: last[1] - 3 + 'px', backgroundColor: color }}
        ></div>
      </div>
      <div className="prices">
        <p className={flashing ? (c.up ? 'price chip up' : 'price chip down') : 'price chip'}>{formatPrice(c.price)}</p>
        <p className={c.change >= 0 ? 'pill gain' : 'pill loss'}>{formatChange(c.change)}</p>
      </div>
    </div>
  );
}

// The segment indicator's class per filter: whole literal strings, not built from the value.
const SEG_THUMB = { all: 'seg-thumb seg-all', up: 'seg-thumb seg-up', down: 'seg-thumb seg-down' };
const keyOf = (c: Coin) => String(c.id);

function Markets({ k, live }: { k: number; live: boolean }) {
  const [filter, setFilter] = useState<keyof typeof SEG_THUMB>('all');
  const items = filter === 'all' ? COINS : COINS.filter((c) => (filter === 'up' ? c.change >= 0 : c.change < 0));
  let total = 0;
  for (const i of HOLDINGS) total += (COINS[i].price * (i + 1)) / 10;
  const hero = chart(COINS[HOLDINGS[0]].series, 280, 56);
  // A new renderItem each tick: the List renders its rows again, as the Octane list does.
  const renderItem = useCallback(({ item }: { item: Coin }) => <Row coin={item} k={k} />, [k]);
  return (
    <>
      <div className="hero">
        <p className="hero-label">Portfolio</p>
        <p className="hero-value">{formatPrice(total)}</p>
        <p className="hero-sub">{(live ? 'Live · ' : 'Paused · ') + k + ' ticks'}</p>
        <svg className="hero-chart" width="280" height="56" viewBox="0 0 280 56" fill="none">
          <polyline
            points={hero.pts}
            stroke="rgba(255,255,255,0.9)"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <div className="seg">
        <div className={SEG_THUMB[filter]}></div>
        <button className={filter === 'all' ? 'seg-b on' : 'seg-b'} onClick={() => setFilter('all')}>
          All
        </button>
        <button className={filter === 'up' ? 'seg-b on' : 'seg-b'} onClick={() => setFilter('up')}>
          Gainers
        </button>
        <button className={filter === 'down' ? 'seg-b on' : 'seg-b'} onClick={() => setFilter('down')}>
          Losers
        </button>
      </div>
      <p className="count">{items.length + ' coins'}</p>
      <List data={items} itemHeight={64} keyExtractor={keyOf} renderItem={renderItem} />
    </>
  );
}

// Each card carries its two class strings whole (resting, picked), so no class is built at render.
const CARDS = [
  { id: 'a', title: 'Aurora', sub: 'linear-gradient(135deg)', cls: 'card card-a', picked: 'card card-a picked' },
  { id: 'b', title: 'Ember', sub: 'to bottom right', cls: 'card card-b', picked: 'card card-b picked' },
  { id: 'c', title: 'Lagoon', sub: '3 stops', cls: 'card card-c', picked: 'card card-c picked' },
  { id: 'd', title: 'Orchid', sub: '45deg, two stops', cls: 'card card-d', picked: 'card card-d picked' },
];

function Motion() {
  const [picked, setPicked] = useState('');
  return (
    <>
      <div className="cards">
        {CARDS.map((card) => (
          <div
            className={picked === card.id ? card.picked : card.cls}
            key={card.id}
            onClick={() => setPicked(picked === card.id ? '' : card.id)}
          >
            <p className="card-title">{card.title}</p>
            <p className="card-sub">{card.sub}</p>
          </div>
        ))}
      </div>
      <div className="stage">
        <div className="orb"></div>
        <div className="spinner"></div>
        <div className="bars">
          <div className="bar b1"></div>
          <div className="bar b2"></div>
          <div className="bar b3"></div>
          <div className="bar b4"></div>
          <div className="bar b5"></div>
        </div>
      </div>
    </>
  );
}

export default function App() {
  const [tab, setTab] = useState('markets');
  const [live, setLive] = useState(true);
  const [k, setK] = useState(0);

  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => {
      K += 1;
      tick(COINS, K);
      setK(K);
    }, 100);
    return () => clearInterval(id);
  }, [live]);

  return (
    <main className="app">
      <div className="top">
        <p className="brand">BakeNative</p>
        <div className="tabs">
          <div className={tab === 'motion' ? 'tab-thumb tab-motion' : 'tab-thumb'}></div>
          <div className="tab" role="button" onClick={() => setTab('markets')}>
            Markets
          </div>
          <div className="tab" role="button" onClick={() => setTab('motion')}>
            Motion
          </div>
        </div>
        <div className={live ? 'live' : 'live live-off'} role="button" aria-label="Live" onClick={() => setLive(!live)}>
          <div className="live-dot"></div>
        </div>
      </div>
      {tab === 'markets' ? <Markets k={k} live={live} /> : <Motion />}
    </main>
  );
}
