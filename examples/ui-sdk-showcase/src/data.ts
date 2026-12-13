// Demo data for the release dashboard: deterministic, so every target (and the build-time
// snapshot) draws the same numbers.

export type Range = '24h' | '7d' | '30d';

export const RANGES: { value: Range; label: string }[] = [
  { value: '24h', label: '24h' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
];

/** A smooth, repeatable wave: n points between lo and hi. */
function series(n: number, seed: number, lo: number, hi: number) {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / Math.max(1, n - 1);
    const w =
      0.5 + 0.28 * Math.sin(seed + t * 5.1) + 0.16 * Math.sin(seed * 2.3 + t * 13.7) + 0.06 * Math.cos(seed + i * 1.9);
    out.push(Math.round(lo + (hi - lo) * Math.min(1, Math.max(0, w))));
  }
  return out;
}

export type Point = { key: string; label: string; requests: number; errors: number };

function points(range: Range): Point[] {
  const n = range === '24h' ? 12 : range === '7d' ? 7 : 15;
  const req = series(n, range === '24h' ? 1.2 : range === '7d' ? 2.6 : 4.1, 38, 96);
  const err = series(n, range === '24h' ? 3.3 : range === '7d' ? 0.7 : 5.2, 2, 14);
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return req.map((r, i) => ({
    key: range + i,
    label: range === '24h' ? `${String(i * 2).padStart(2, '0')}:00` : range === '7d' ? days[i] : `Nov ${i * 2 + 1}`,
    requests: r,
    errors: err[i],
  }));
}

export type Kpi = {
  key: string;
  label: string;
  value: string;
  unit: string;
  delta: string;
  good: boolean;
  spark: number[];
};

function kpis(range: Range): Kpi[] {
  const k = range === '24h' ? 0 : range === '7d' ? 1 : 2;
  return [
    {
      key: 'req',
      label: 'Requests',
      value: ['1.24', '8.61', '36.9'][k],
      unit: 'M',
      delta: ['+4.2%', '+11.8%', '+23.5%'][k],
      good: true,
      spark: series(10, 1 + k, 20, 100),
    },
    {
      key: 'p95',
      label: 'p95 latency',
      value: ['182', '176', '191'][k],
      unit: 'ms',
      delta: ['−6 ms', '−14 ms', '+9 ms'][k],
      good: k !== 2,
      spark: series(10, 3 + k, 20, 100),
    },
    {
      key: 'err',
      label: 'Error rate',
      value: ['0.21', '0.34', '0.29'][k],
      unit: '%',
      delta: ['−0.04', '+0.08', '−0.02'][k],
      good: k !== 1,
      spark: series(10, 5 + k, 20, 100),
    },
    {
      key: 'up',
      label: 'Uptime',
      value: ['100', '99.98', '99.95'][k],
      unit: '%',
      delta: ['steady', 'steady', '1 incident'][k],
      good: k !== 2,
      spark: series(10, 7 + k, 70, 100),
    },
  ];
}

export const DATA: Record<Range, { points: Point[]; kpis: Kpi[] }> = {
  '24h': { points: points('24h'), kpis: kpis('24h') },
  '7d': { points: points('7d'), kpis: kpis('7d') },
  '30d': { points: points('30d'), kpis: kpis('30d') },
};

export type Service = { name: string; region: string; version: string; latency: string; healthy: boolean };

export const SERVICES: Service[] = [
  { name: 'checkout-api', region: 'us-east-1', version: 'v412', latency: '142 ms', healthy: true },
  { name: 'search', region: 'eu-west-1', version: 'v98', latency: '88 ms', healthy: true },
  { name: 'media-resizer', region: 'ap-northeast-2', version: 'v57', latency: '611 ms', healthy: false },
  { name: 'auth', region: 'us-east-1', version: 'v233', latency: '64 ms', healthy: true },
  { name: 'notifications', region: 'eu-central-1', version: 'v140', latency: '120 ms', healthy: true },
  { name: 'billing-worker', region: 'us-west-2', version: 'v76', latency: '203 ms', healthy: true },
];

export type Deploy = {
  id: string;
  service: string;
  author: string;
  when: string;
  status: 'live' | 'rolled back' | 'building' | 'queued';
};

export const DEPLOYS: Deploy[] = [
  { id: 'd5', service: 'checkout-api', author: 'Mina', when: '12 min ago', status: 'live' },
  { id: 'd4', service: 'search', author: 'Jae', when: '1 h ago', status: 'live' },
  { id: 'd3', service: 'media-resizer', author: 'Sora', when: '3 h ago', status: 'rolled back' },
  { id: 'd2', service: 'auth', author: 'Dan', when: 'Yesterday', status: 'live' },
];

export const TEAM = [
  { initials: 'MK', name: 'Mina Kim', role: 'On call until 18:00' },
  { initials: 'JP', name: 'Jae Park', role: 'Next on call' },
  { initials: 'SL', name: 'Sora Lee', role: 'Incident lead' },
  { initials: 'DH', name: 'Dan Han', role: 'Reviewer' },
];

export type Incident = {
  key: string;
  title: string;
  service: string;
  when: string;
  severity: 'SEV1' | 'SEV2' | 'SEV3';
  summary: string;
  steps: string[];
};

export const INCIDENTS: Incident[] = [
  {
    key: 'inc-42',
    title: 'media-resizer p95 over 600 ms',
    service: 'media-resizer',
    when: 'Ongoing · 38 min',
    severity: 'SEV2',
    summary: 'A cold cache after the v57 rollout sends every resize to origin.',
    steps: ['06:12 Alert fired: p95 611 ms', '06:15 Sora acknowledged', '06:31 Rolled back to v56 in ap-northeast-2'],
  },
  {
    key: 'inc-41',
    title: 'Checkout 5xx spike',
    service: 'checkout-api',
    when: 'Yesterday · 12 min',
    severity: 'SEV1',
    summary: 'A config push dropped the payments timeout to 200 ms.',
    steps: ['14:02 Error rate 3.1%', '14:06 Config reverted', '14:14 Resolved, postmortem scheduled'],
  },
  {
    key: 'inc-40',
    title: 'Search index lag',
    service: 'search',
    when: 'Nov 24 · 2 h',
    severity: 'SEV3',
    summary: 'Reindex jobs queued behind a stuck worker in eu-west-1.',
    steps: ['09:40 Lag 14 min', '10:05 Worker restarted', '11:38 Caught up'],
  },
];

export type LogLine = { key: string; time: string; service: string; message: string; level: 'info' | 'warn' | 'error' };

const LOG_MESSAGES = [
  ['checkout-api', 'Deployed v412 to 100%', 'info'],
  ['media-resizer', 'p95 611 ms over budget (500 ms)', 'error'],
  ['auth', 'Token signing key rotated', 'info'],
  ['search', 'Index lag back under 30 s', 'info'],
  ['billing-worker', 'Retrying 3 invoices after timeout', 'warn'],
  ['notifications', 'Digest sent to 1,204 workspaces', 'info'],
  ['media-resizer', 'Rolled back to v56 in ap-northeast-2', 'warn'],
  ['checkout-api', 'Canary at 5% healthy for 30 min', 'info'],
  ['auth', 'Rate limit raised for /token to 600/min', 'info'],
  ['search', 'Worker eu-west-1-3 restarted', 'warn'],
  ['billing-worker', 'Invoice run finished: 8,410 sent', 'info'],
  ['checkout-api', '5xx rate back under 0.1%', 'info'],
] as const;

export const LOGS: LogLine[] = LOG_MESSAGES.map(([service, message, level], i) => ({
  key: 'log' + i,
  time: `${String(9 - Math.floor(i / 2)).padStart(2, '0')}:${String(55 - (i % 2) * 25).padStart(2, '0')}`,
  service,
  message,
  level,
}));

export const STRATEGIES = [
  { value: 'canary', label: 'Canary', note: 'A share of traffic first, then everyone' },
  { value: 'blue-green', label: 'Blue-green', note: 'Switch all traffic once the new set is healthy' },
  { value: 'all', label: 'All at once', note: 'Fastest; no gradual rollout' },
];
