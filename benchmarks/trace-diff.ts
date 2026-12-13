#!/usr/bin/env node
/**
 * Compare two BakeNative benchmark traces (.trace.json) phase by phase.
 *
 * Usage:
 *   node benchmarks/trace-diff.ts <before.trace.json> <after.trace.json> [--json]
 */
import { resolve } from 'node:path';
import { compareTraces, formatTraceDiffMarkdown, readTraceFile } from './trace.ts';

const args = process.argv.slice(2);
const positional = args.filter((a) => !a.startsWith('--'));
const asJson = args.includes('--json');

if (positional.length < 2 || args.includes('--help') || args.includes('-h')) {
  console.log('Usage: node benchmarks/trace-diff.ts <before.trace.json> <after.trace.json> [--json]');
  process.exit(positional.length < 2 && !args.includes('--help') && !args.includes('-h') ? 1 : 0);
}

const before = readTraceFile(resolve(positional[0]!));
const after = readTraceFile(resolve(positional[1]!));
const report = compareTraces(before, after);

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(formatTraceDiffMarkdown(report));
}
