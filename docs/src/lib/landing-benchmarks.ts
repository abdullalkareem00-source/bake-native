import rawBenchmarks from '@/data/benchmarks.json';
import { buildLandingBenchmarks, type LandingBenchmarkDataset } from './landing-benchmarks-core';

export * from './landing-benchmarks-core';

export const landingBenchmarks = buildLandingBenchmarks(rawBenchmarks as unknown as LandingBenchmarkDataset);
