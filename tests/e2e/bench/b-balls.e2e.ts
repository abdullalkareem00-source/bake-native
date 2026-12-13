import { androidArms } from '../../../benchmarks/android-arms.ts';
import { describe, expect, IOS_ARMS, test } from './fixtures';

function coarseBallCounts(): number[] {
  return (process.env.BENCH_BALL_COUNTS ?? '100,200,300,500,1000')
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
}

describe('B: Bouncing Balls Scaling (Direct Ref)', () => {
  test('B1: 4-way Bouncing Balls capacity & majority-confirmed refinement sweep', async ({
    benchDevice,
    benchRunner,
  }) => {
    const counts = coarseBallCounts();
    const armsForCount =
      benchDevice.platform === 'android' ? (count: number) => androidArms('B', count) : IOS_ARMS.ballsRef;
    const matrix = await benchRunner.runBallsSweep(counts, armsForCount);
    expect(Object.keys(matrix).length).toBeGreaterThanOrEqual(counts.length);
  });
});
