import { androidArms } from '../../../benchmarks/android-arms.ts';
import { describe, expect, IOS_ARMS, test } from './fixtures';

const INTERACTION_RUNS = Number(process.env.BENCH_INTERACTION_RUNS ?? 3);
const TAP_DELAYS = (process.env.BENCH_TAP_DELAYS ?? '0,16,50,100,200')
  .split(',')
  .map((s) => Number(s.trim()))
  .filter((n) => Number.isFinite(n) && n >= 0);

describe('D: First Interaction — Early Tap Capture & Replay (Norrow)', () => {
  test('D1: First tap at 0/16/50/100/200ms after first content + warm second tap', async ({
    benchDevice,
    benchRunner,
  }) => {
    const armsForDelay =
      benchDevice.platform === 'android'
        ? (delayMs: number) => androidArms('D', delayMs)
        : (delayMs: number) => IOS_ARMS.firstInteraction(delayMs);
    const rows = await benchRunner.runFirstInteraction(armsForDelay, {
      tapDelaysMs: TAP_DELAYS,
      runs: INTERACTION_RUNS,
    });
    expect(rows.length).toBe(4);
  });
});
