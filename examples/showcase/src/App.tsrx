import { useState, useEffect } from 'octane';
import { List } from '@bake-native/octane';
import { makeCoins, tick, formatPrice, formatChange, chart } from './data.js';

// One source for web, macOS and iOS. Markets: 5,000 coins in a List, 40 of them ticking
// every 100 ms (price chips flash, charts scroll, rings pulse); Motion: gradients and native
// transitions and keyframes. Every animation runs in Core Animation on native (no JS frames).
const COINS = makeCoins(5000);
const HOLDINGS = [0, 7, 42, 99, 314];
let K = 0;

function Row(props) @{
  const c = props.coin;
  const { pts, last } = chart(c.series);
  const color = c.change >= 0 ? '#22c55e' : '#f43f5e';
  const flashing = c.tick === props.k && props.k > 0;
  <div class="row">
    <div class="icon" style={{ backgroundColor: 'hsl(' + c.hue + ', 60%, 45%)' }}>
      <span class="letter">{c.ticker[0] as string}</span>
    </div>
    <div class="names">
      <p class="name">{c.name as string}</p>
      <p class="ticker">{c.ticker as string}</p>
    </div>
    <div class="chart">
      <svg class="line" width="96" height="32" viewBox="0 0 96 32" fill="none">
        <polyline points={pts} stroke={color} stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" />
      </svg>
      <div class="ring" style={{ left: last[0] - 9 + 'px', top: last[1] - 9 + 'px', backgroundColor: color }}></div>
      <div class="dot" style={{ left: last[0] - 3 + 'px', top: last[1] - 3 + 'px', backgroundColor: color }}></div>
    </div>
    <div class="prices">
      <p class={flashing ? (c.up ? 'price chip up' : 'price chip down') : 'price chip'}>{formatPrice(c.price)}</p>
      <p class={c.change >= 0 ? 'pill gain' : 'pill loss'}>{formatChange(c.change)}</p>
    </div>
  </div>
}

// The segment indicator's class per filter: whole literal strings, not built from the value.
const SEG_THUMB = { all: 'seg-thumb seg-all', up: 'seg-thumb seg-up', down: 'seg-thumb seg-down' };

function Markets(props) @{
  const [filter, setFilter] = useState('all');
  const items = filter === 'all' ? COINS : COINS.filter((c) => (filter === 'up' ? c.change >= 0 : c.change < 0));
  let total = 0;
  for (const i of HOLDINGS) total += COINS[i].price * (i + 1) / 10;
  const hero = chart(COINS[HOLDINGS[0]].series, 280, 56);
  <>
    <div class="hero">
      <p class="hero-label">Portfolio</p>
      <p class="hero-value">{formatPrice(total)}</p>
      <p class="hero-sub">{(props.live ? 'Live · ' : 'Paused · ') + props.k + ' ticks'}</p>
      <svg class="hero-chart" width="280" height="56" viewBox="0 0 280 56" fill="none">
        <polyline points={hero.pts} stroke="rgba(255,255,255,0.9)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
      </svg>
    </div>
    <div class="seg">
      <div class={SEG_THUMB[filter]}></div>
      <button class={filter === 'all' ? 'seg-b on' : 'seg-b'} onClick={() => setFilter('all')}>All</button>
      <button class={filter === 'up' ? 'seg-b on' : 'seg-b'} onClick={() => setFilter('up')}>Gainers</button>
      <button class={filter === 'down' ? 'seg-b on' : 'seg-b'} onClick={() => setFilter('down')}>Losers</button>
    </div>
    <p class="count">{items.length + ' coins'}</p>
    <List data={items} itemHeight={64} renderItem={({ item: c }) => <Row coin={c} k={props.k} />} />
  </>
}

// Each card carries its two class strings whole (resting, picked), so no class is built at render.
const CARDS = [
  { id: 'a', title: 'Aurora', sub: 'linear-gradient(135deg)', cls: 'card card-a', picked: 'card card-a picked' },
  { id: 'b', title: 'Ember', sub: 'to bottom right', cls: 'card card-b', picked: 'card card-b picked' },
  { id: 'c', title: 'Lagoon', sub: '3 stops', cls: 'card card-c', picked: 'card card-c picked' },
  { id: 'd', title: 'Orchid', sub: '45deg, two stops', cls: 'card card-d', picked: 'card card-d picked' },
];

function Motion() @{
  const [picked, setPicked] = useState('');
  <>
    <div class="cards">
      @for (const card of CARDS; key card.id) {
        <div class={picked === card.id ? card.picked : card.cls} onClick={() => setPicked(picked === card.id ? '' : card.id)}>
          <p class="card-title">{card.title as string}</p>
          <p class="card-sub">{card.sub as string}</p>
        </div>
      }
    </div>
    <div class="stage">
      <div class="orb"></div>
      <div class="spinner"></div>
      <div class="bars">
        <div class="bar b1"></div>
        <div class="bar b2"></div>
        <div class="bar b3"></div>
        <div class="bar b4"></div>
        <div class="bar b5"></div>
      </div>
    </div>
  </>
}

export function App() @{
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

  <>
    <main class="app">
      <div class="top">
        <p class="brand">BakeNative</p>
        <div class="tabs">
          <div class={tab === 'motion' ? 'tab-thumb tab-motion' : 'tab-thumb'}></div>
          <div class="tab" role="button" onClick={() => setTab('markets')}>Markets</div>
          <div class="tab" role="button" onClick={() => setTab('motion')}>Motion</div>
        </div>
        <div class={live ? 'live' : 'live live-off'} role="button" aria-label="Live" onClick={() => setLive(!live)}>
          <div class="live-dot"></div>
        </div>
      </div>
      @if (tab === 'markets') {
        <Markets k={k} live={live} />
      } @else {
        <Motion />
      }
    </main>
  </>
}
