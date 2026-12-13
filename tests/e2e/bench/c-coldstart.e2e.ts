import { androidArms } from '../../../benchmarks/android-arms.ts';
import { describe, expect, IOS_ARMS, test } from './fixtures';

const COLD_RUNS = Number(process.env.BENCH_COLD_RUNS ?? 5);

describe('C: Cold Start — Realistic Storefront App (Norrow)', () => {
  test('C1: Realistic Norrow storefront app cold start (5 interleaved launches)', async ({
    benchDevice,
    benchRunner,
  }) => {
    const arms = benchDevice.platform === 'android' ? androidArms('C') : IOS_ARMS.coldNorrow;
    const rows = await benchRunner.runColdStart('norrow', arms, {
      runs: COLD_RUNS,
      minMatched: 4,
    });
    expect(rows.length).toBe(4);
  });
});
