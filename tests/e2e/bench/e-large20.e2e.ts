import { androidArms } from '../../../benchmarks/android-arms.ts';
import { describe, expect, IOS_ARMS, test } from './fixtures';

const LARGE20_RUNS = Number(process.env.BENCH_LARGE20_RUNS ?? 5);

describe('E: 20-Screen Large App — Resumable QRL vs Static Hermes vs Fabric', () => {
  test('E1: 20-screen heavy catalog app cold start & first interaction (5 interleaved launches)', async ({
    benchDevice,
    benchRunner,
  }) => {
    const arms = benchDevice.platform === 'android' ? androidArms('E') : IOS_ARMS.large20;
    const rows = await benchRunner.runLarge20(arms, { runs: LARGE20_RUNS });
    expect(rows.length).toBe(4);
  });
});
