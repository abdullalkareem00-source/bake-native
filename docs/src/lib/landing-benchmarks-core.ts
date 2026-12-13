export interface CoinListRow {
  id: string;
  name: string;
  shortName: string;
  fps?: number;
  drops25?: number;
  cpuMsPerSec: number;
  memEndMb: number;
}

export interface ColdStartRow {
  id: string;
  name: string;
  shortName: string;
  firstContentMs: number;
  interactiveMs?: number;
  memAtFirstMb?: number;
  totalViews?: number;
  loadedImages?: number;
  notes?: string;
}

export interface BenchmarkDevice {
  platform: 'ios' | 'android';
  targetKey?: string;
  name: string;
  model: string;
  os: string;
  refreshHz: number;
  A?: { coinlist20hz?: CoinListRow[] };
  C?: { norrow?: ColdStartRow[] };
}

export interface IndexedStartupRow {
  id: string;
  name: string;
  shortName: string;
  headlineMs: number;
  settledMs?: number;
}

export interface IndexedStartupData {
  device: string;
  os: string;
  takes: number;
  workload: string;
  greenfield: IndexedStartupRow[];
  brownfield: IndexedStartupRow[];
}

export interface LandingBenchmarkDataset {
  schemaVersion?: number;
  updatedAt: string;
  devices: Record<string, BenchmarkDevice>;
  indexedStartup?: IndexedStartupData;
}

export interface LandingBenchmarkBarRow {
  id: string;
  name: string;
  value: number;
  display: string;
  highlight: boolean;
}

export interface LandingBenchmarkCard {
  id: string;
  title: string;
  sub: string;
  rows: LandingBenchmarkBarRow[];
}

export interface LandingNorrowDemo {
  video: 'indexed' | 'brownfield';
  label: string;
  shortLabel: string;
  headlineMsDisplay: string;
  caption: string;
}

export interface LandingLaunchReplayData {
  deviceLabel: string;
  endMs: number;
  cold: {
    firstContentMs: number;
    createdViews: number;
  };
  warm: {
    firstContentMs: number;
    hydratedMs: number;
    createdViews: 0;
    matchedViews: number;
  };
}

export interface LandingAgentPerfData {
  totalViews: number;
  loadedImages: number;
  firstCommitMs: number | null;
  firstContentMs: number;
  hydratedMs: number;
}

export interface LandingBenchmarksView {
  updatedAt: string;
  devicesSummary: string;
  indexedStartup: {
    device: string;
    brownfieldBakeMsDisplay: string;
  };
  norrowDemos: LandingNorrowDemo[];
  launchReplay: LandingLaunchReplayData;
  agentPerf: LandingAgentPerfData;
  cards: LandingBenchmarkCard[];
}

const TAKES_WORDS: Record<number, string> = {
  1: 'One',
  2: 'Two',
  3: 'Three',
  4: 'Four',
  5: 'Five',
  6: 'Six',
  7: 'Seven',
  8: 'Eight',
  9: 'Nine',
  10: 'Ten',
};

// Arms shown only on the comparison page, never on the landing page or docs introduction.
const COMPARISON_ONLY_IDS = new Set(['nitro-ui']);

function onLanding<T extends { id: string }>(rows: readonly T[] | undefined): T[] | undefined {
  return rows?.filter((row) => !COMPARISON_ONLY_IDS.has(row.id));
}

function landingDataset(data: LandingBenchmarkDataset): LandingBenchmarkDataset {
  const devices: Record<string, BenchmarkDevice> = {};
  for (const [key, dev] of Object.entries(data.devices ?? {})) {
    devices[key] = {
      ...dev,
      A: dev.A && { ...dev.A, coinlist20hz: onLanding(dev.A.coinlist20hz) },
      C: dev.C && { ...dev.C, norrow: onLanding(dev.C.norrow) },
    };
  }
  const idx = data.indexedStartup;
  return {
    ...data,
    devices,
    indexedStartup: idx && { ...idx, greenfield: onLanding(idx.greenfield)!, brownfield: onLanding(idx.brownfield)! },
  };
}

function isBakeNative(id: string): boolean {
  return id.startsWith('bakenative-');
}

function shortDeviceName(dev: Pick<BenchmarkDevice, 'name'>): string {
  return dev.name.replace(/^Apple\s+|^Samsung\s+/i, '');
}

function shortOsLabel(os: string): string {
  return os.split(',')[0]?.trim() || os;
}

function fmtIntComma(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

function fmtNumber(n: number): string {
  if (Number.isInteger(n)) return n.toLocaleString('en-US');
  return n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function fmtListJoin(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

function landingArmLabel(row: { id: string; shortName: string }, section: 'A' | 'C'): string {
  if (row.id === 'bakenative-octane') return 'BakeNative (Octane)';
  if (row.id === 'bakenative-react') return 'BakeNative (React)';
  if (row.id === 'bakenative-aot') return 'BakeNative (AOT)';
  if (row.id === 'react-native') return section === 'C' ? 'React Native' : row.shortName;
  return row.shortName;
}

function orderedDevices(devices: Record<string, BenchmarkDevice>): BenchmarkDevice[] {
  return Object.values(devices).sort((a, b) => {
    const pa = a.platform === 'ios' ? 0 : 1;
    const pb = b.platform === 'ios' ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return a.name.localeCompare(b.name);
  });
}

function sortColdStart(rows: readonly ColdStartRow[]): ColdStartRow[] {
  return [...rows].sort((a, b) => {
    if (a.firstContentMs !== b.firstContentMs) return a.firstContentMs - b.firstContentMs;
    return (a.memAtFirstMb ?? 99999) - (b.memAtFirstMb ?? 99999);
  });
}

function formatIndexedComparison(rows: readonly IndexedStartupRow[]): string {
  return [...rows]
    .sort((a, b) => a.headlineMs - b.headlineMs)
    .map((row) =>
      row.settledMs != null
        ? `${row.shortName} ${fmtNumber(row.headlineMs)} ms (${fmtNumber(row.settledMs)} ms settled)`
        : `${row.shortName} ${fmtNumber(row.headlineMs)} ms`,
    )
    .join(' vs ');
}

function parseFirstCommitMs(notes?: string): number | null {
  const match = notes?.match(/firstCommit\s+([\d.]+)\s*ms/i);
  if (!match?.[1]) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? Number(parsed.toFixed(1)) : null;
}

export function buildLandingBenchmarks(dataset: LandingBenchmarkDataset): LandingBenchmarksView {
  const data = landingDataset(dataset);
  const devices = orderedDevices(data.devices ?? {});
  const iosDevice = devices.find((d) => d.platform === 'ios');
  const androidDevice = devices.find((d) => d.platform === 'android');
  const devicesSummary = fmtListJoin(devices.map(shortDeviceName));

  const cards: LandingBenchmarkCard[] = [];

  if (data.indexedStartup?.brownfield?.length) {
    const sorted = [...data.indexedStartup.brownfield].sort((a, b) => a.headlineMs - b.headlineMs);
    cards.push({
      id: 'brownfield-heavy-js',
      title: 'Brownfield cold start · heavy JS',
      sub: `${data.indexedStartup.device} · 0 preload`,
      rows: sorted.map((row) => ({
        id: row.id,
        name: row.name,
        value: row.headlineMs,
        display: `${fmtNumber(row.headlineMs)} ms`,
        highlight: isBakeNative(row.id),
      })),
    });
  }

  const androidNorrow = androidDevice?.C?.norrow;
  if (androidDevice && androidNorrow?.length) {
    const sorted = sortColdStart(androidNorrow);
    cards.push({
      id: 'norrow-cold-start-android',
      title: `Norrow cold start · ${shortOsLabel(androidDevice.os)}`,
      sub: `${shortDeviceName(androidDevice)} · first content`,
      rows: sorted.map((row) => ({
        id: row.id,
        name: landingArmLabel(row, 'C'),
        value: row.firstContentMs,
        display: `${fmtIntComma(row.firstContentMs)} ms`,
        highlight: isBakeNative(row.id),
      })),
    });
  }

  const iosCoinlist = iosDevice?.A?.coinlist20hz;
  if (iosDevice && iosCoinlist?.length) {
    const allSmooth = iosCoinlist.every((r) => (r.fps ?? 0) >= iosDevice.refreshHz - 1);
    const maxDrops = Math.max(...iosCoinlist.map((r) => r.drops25 ?? 0));
    const sorted = [...iosCoinlist].sort(
      (a, b) => a.cpuMsPerSec - b.cpuMsPerSec || a.memEndMb - b.memEndMb || (a.drops25 ?? 9999) - (b.drops25 ?? 9999),
    );
    cards.push({
      id: 'coinlist-cpu-ios',
      title: allSmooth
        ? `5,000-coin 20 Hz CPU @ ${iosDevice.refreshHz} FPS`
        : `5,000-coin 20 Hz CPU (${iosDevice.refreshHz} Hz)`,
      sub: maxDrops === 0 ? `${shortDeviceName(iosDevice)} · 0 drops` : `${shortDeviceName(iosDevice)} · App CPU`,
      rows: sorted.map((row) => ({
        id: row.id,
        name: landingArmLabel(row, 'A'),
        value: row.cpuMsPerSec,
        display: `${fmtIntComma(row.cpuMsPerSec)} ms/s`,
        highlight: isBakeNative(row.id),
      })),
    });
  }

  const androidCoinlist = androidDevice?.A?.coinlist20hz;
  if (androidDevice && androidCoinlist?.length) {
    const allSmooth = androidCoinlist.every((r) => (r.fps ?? 0) >= androidDevice.refreshHz - 1);
    const unit = androidDevice.platform === 'ios' ? 'MiB' : 'MB';
    const memLabel = androidDevice.platform === 'ios' ? 'phys_footprint' : 'Total PSS';
    const sorted = [...androidCoinlist].sort((a, b) => a.memEndMb - b.memEndMb || a.cpuMsPerSec - b.cpuMsPerSec);
    cards.push({
      id: 'coinlist-memory-android',
      title: allSmooth
        ? `5,000-coin 20 Hz memory @ ${androidDevice.refreshHz} FPS`
        : `5,000-coin 20 Hz memory (${androidDevice.refreshHz} Hz)`,
      sub: `${shortDeviceName(androidDevice)} · ${memLabel}`,
      rows: sorted.map((row) => ({
        id: row.id,
        name: landingArmLabel(row, 'A'),
        value: row.memEndMb,
        display: `${row.memEndMb.toFixed(1)} ${unit}`,
        highlight: isBakeNative(row.id),
      })),
    });
  }

  const replayDevice =
    (iosDevice?.C?.norrow?.length ? iosDevice : undefined) ?? devices.find((d) => d.C?.norrow?.length);
  const replayRows = sortColdStart(replayDevice?.C?.norrow ?? []);
  const warmRow = replayRows.find((r) => isBakeNative(r.id)) ?? replayRows[0];
  const coldRow =
    replayRows.find((r) => r.id === 'react-native') ?? [...replayRows].reverse().find((r) => !isBakeNative(r.id));

  const warmFirstContentMs = Number((warmRow?.firstContentMs ?? 80.5).toFixed(1));
  const warmHydratedMs = Number((warmRow?.interactiveMs ?? warmRow?.firstContentMs ?? 97.1).toFixed(1));
  const coldFirstContentMs = Number((coldRow?.firstContentMs ?? 140.3).toFixed(1));
  const endMs = Math.ceil((Math.max(coldFirstContentMs, warmHydratedMs) * 1.15) / 20) * 20;

  const launchReplay: LandingLaunchReplayData = {
    deviceLabel: replayDevice ? shortDeviceName(replayDevice) : 'iPhone 12',
    endMs,
    cold: {
      firstContentMs: coldFirstContentMs,
      createdViews: coldRow?.totalViews ?? warmRow?.totalViews ?? 127,
    },
    warm: {
      firstContentMs: warmFirstContentMs,
      hydratedMs: warmHydratedMs,
      createdViews: 0,
      matchedViews: warmRow?.totalViews ?? 128,
    },
  };

  const agentPerf: LandingAgentPerfData = {
    totalViews: warmRow?.totalViews ?? 128,
    loadedImages: warmRow?.loadedImages ?? 6,
    firstCommitMs: parseFirstCommitMs(warmRow?.notes),
    firstContentMs: warmFirstContentMs,
    hydratedMs: warmHydratedMs,
  };

  const idx = data.indexedStartup;
  const takesWord = idx ? (TAKES_WORDS[idx.takes] ?? String(idx.takes)) : 'Six';
  const greenfieldBake = idx?.greenfield.find((r) => isBakeNative(r.id)) ?? idx?.greenfield[0];
  const brownfieldBake = idx?.brownfield.find((r) => isBakeNative(r.id)) ?? idx?.brownfield[0];

  const norrowDemos: LandingNorrowDemo[] = idx
    ? [
        {
          video: 'indexed',
          label: `Greenfield · cold start (${((greenfieldBake?.headlineMs ?? 302) / 1000).toFixed(3)} s)`,
          shortLabel: 'New app',
          headlineMsDisplay: `${fmtNumber(greenfieldBake?.headlineMs ?? 302)} ms`,
          caption: `From the ${idx.device} Home Screen (${idx.os}). Each app loads a ${idx.workload} before its first render. ${takesWord}-take median to headline readable: ${formatIndexedComparison(idx.greenfield)}. With light startup JavaScript the apps are close. Input readiness is not measured.`,
        },
        {
          video: 'brownfield',
          label: `Brownfield · cold start (${((brownfieldBake?.headlineMs ?? 300) / 1000).toFixed(3)} s)`,
          shortLabel: 'Existing app',
          headlineMsDisplay: `${fmtNumber(brownfieldBake?.headlineMs ?? 300)} ms`,
          caption: `Opened on tap inside the same native UIKit host with zero bundle or runtime preload (${idx.device}, ${idx.os}). Same ${idx.workload}. ${takesWord}-take median to headline readable: ${formatIndexedComparison(idx.brownfield)}. Input readiness is not measured.`,
        },
      ]
    : [];

  return {
    updatedAt: data.updatedAt,
    devicesSummary,
    indexedStartup: {
      device: idx?.device ?? launchReplay.deviceLabel,
      brownfieldBakeMsDisplay: `${fmtNumber(brownfieldBake?.headlineMs ?? 300)} ms`,
    },
    norrowDemos,
    launchReplay,
    agentPerf,
    cards,
  };
}
