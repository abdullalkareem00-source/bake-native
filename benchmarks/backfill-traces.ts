#!/usr/bin/env node
/**
 * Ensures every existing benchmark row in `benchmarks/results/latest.json` has a
 * canonical Perfetto-compatible trace file in `benchmarks/results/traces/` and a
 * matching `traceSummary`. Existing `native` or `headless` traces are preserved;
 * rows captured before trace emission are explicitly tagged `traceSource: 'reconstructed'`.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rankBallsCapacity } from './ranking.ts';
import { buildReconstructedTrace, extractTraceSummary, traceSlug, writeTraceFile } from './trace.ts';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LATEST_JSON = resolve(REPO, 'benchmarks/results/latest.json');
const TRACES_DIR = resolve(REPO, 'benchmarks/results/traces');

function backfill() {
  const data = JSON.parse(readFileSync(LATEST_JSON, 'utf8'));
  let created = 0;

  for (const [deviceKey, dev] of Object.entries<any>(data.devices ?? {})) {
    // Section A: CoinList
    for (const row of dev.A?.coinlist20hz ?? []) {
      const slug = traceSlug([deviceKey, 'a', 'coinlist20hz', row.id]);
      const fileName = `${slug}.trace.json`;
      const absPath = resolve(TRACES_DIR, fileName);
      if (row.traceSummary?.traceSource === 'native' && existsSync(absPath)) continue;
      if (!existsSync(absPath) || !row.traceSummary) {
        const trace = buildReconstructedTrace(row, {
          section: 'A',
          workload: 'coinlist20hz',
          armId: row.id,
          armName: row.name,
          shortName: row.shortName,
          platform: dev.platform,
          deviceKey,
          deviceName: dev.name,
          model: dev.model,
          os: dev.os,
          refreshHz: dev.refreshHz,
          recordedAt: `${data.updatedAt}T00:00:00.000Z`,
        });
        writeTraceFile(absPath, trace);
        row.traceSummary = extractTraceSummary(trace, `/benchmarks/traces/${fileName}`);
        created += 1;
      }
    }

    // Section B: Bouncing Balls (sustained capacity point per arm)
    if (dev.B?.ballsRef) {
      const cap = rankBallsCapacity(dev.B.ballsRef, dev.refreshHz);
      for (const summary of cap) {
        const count = summary.sustainedAtCount;
        const rowsAtCount = dev.B.ballsRef[String(count)] ?? [];
        const row = rowsAtCount.find((r: any) => r.id === summary.id);
        if (!row) continue;
        const slug = traceSlug([deviceKey, 'b', 'balls', row.id]);
        const fileName = `${slug}.trace.json`;
        const absPath = resolve(TRACES_DIR, fileName);
        if (row.traceSummary?.traceSource === 'native' && existsSync(absPath)) continue;
        if (!existsSync(absPath) || !row.traceSummary) {
          const trace = buildReconstructedTrace(row, {
            section: 'B',
            workload: 'ballsRef',
            armId: row.id,
            armName: row.name ?? summary.name,
            shortName: row.shortName ?? summary.shortName,
            platform: dev.platform,
            deviceKey,
            deviceName: dev.name,
            model: dev.model,
            os: dev.os,
            refreshHz: dev.refreshHz,
            ballCount: count,
            recordedAt: `${data.updatedAt}T00:00:00.000Z`,
          });
          writeTraceFile(absPath, trace);
          row.traceSummary = extractTraceSummary(trace, `/benchmarks/traces/${fileName}`);
          created += 1;
        }
      }
    }

    // Section C: Cold Start (Norrow)
    for (const row of dev.C?.norrow ?? []) {
      const slug = traceSlug([deviceKey, 'c', 'norrow', row.id]);
      const fileName = `${slug}.trace.json`;
      const absPath = resolve(TRACES_DIR, fileName);
      if (row.traceSummary?.traceSource === 'native' && existsSync(absPath)) continue;
      if (!existsSync(absPath) || !row.traceSummary) {
        const trace = buildReconstructedTrace(row, {
          section: 'C',
          workload: 'norrow',
          armId: row.id,
          armName: row.name,
          shortName: row.shortName,
          platform: dev.platform,
          deviceKey,
          deviceName: dev.name,
          model: dev.model,
          os: dev.os,
          refreshHz: dev.refreshHz,
          recordedAt: `${data.updatedAt}T00:00:00.000Z`,
        });
        writeTraceFile(absPath, trace);
        row.traceSummary = extractTraceSummary(trace, `/benchmarks/traces/${fileName}`);
        created += 1;
      }
    }
  }

  const tmp = `${LATEST_JSON}.tmp.${process.pid}`;
  writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  renameSync(tmp, LATEST_JSON);
  console.log(`backfill-traces: wrote ${created} reconstructed trace artifacts`);
}

backfill();
