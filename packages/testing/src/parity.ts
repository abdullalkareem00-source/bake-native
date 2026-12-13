// expectParity: the parity5 verdict (a native host's screen against Chromium, the reference) as
// one e2e step. It runs the comparator the parity5 harnesses use, unchanged: `judge()` in
// tests/e2e/parity5/cell.ts (structure, pixels, text anti-aliasing, platform masks, the noise
// floor, snapshot vs hydrated) with the tolerances in compare.ts. It only decides pass or fail
// the way the parity5 cells do (mac.ts and the e2e tests: ios, windows and android):
//
//   - a cell passes when it has no failures: the judge's, plus the ones the caller found
//     before judging (`failures`: adoption check, host errors, a missing snapshot frame, ...);
//   - a self-test cell (a mutated variant) passes when every injected difference was caught at
//     its node, whatever else differs.
//
// The cell's report.json is written with the harness fields (`failures` including the caller's,
// `selftest`), so the summary (report.ts) reads it as before. On a failing verdict it throws a
// ParityError whose message lists the failures; `error.report` is the report.
//
// The comparator lives with the parity5 cells in tests/e2e (it imports their variants and
// Playwright from there). It is loaded from there on first use; pass `{ judge }` to use another.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CELL_MODULE = new URL('../../../tests/e2e/parity5/cell.ts', import.meta.url);

export class ParityError extends Error {
  report: any;
  constructor(message: any, report: any) {
    super(message);
    this.name = 'ParityError';
    this.report = report;
  }
}

let defaultJudge;
async function loadJudge() {
  defaultJudge ??= (await import(CELL_MODULE.href)).judge;
  return defaultJudge;
}

/**
 * The verdict of a judged cell, as the harnesses print it.
 * @returns {{ ok: boolean, mutation: boolean, failures: string[], selftest: string | null }}
 */
export function verdictOf(report, failures = report.failures ?? []) {
  if (report.caught) {
    const missed = report.caught.filter((c) => !c.caught);
    const selftest = missed.length
      ? 'NOT CAUGHT: ' + missed.map((m) => m.what).join(', ')
      : 'all injected differences caught';
    return { ok: !missed.length, mutation: true, failures, selftest };
  }
  return { ok: failures.length === 0, mutation: false, failures, selftest: null };
}

/**
 * Judges one parity5 cell and throws unless it passes. Same input as `judge()` (dir, platform,
 * variant, hydrated, snapshot, innerScroll, expectViewport, meta), plus:
 * @param {object} cell
 * @param {string[]} [cell.failures]  failures the caller found before judging (counted like the judge's)
 * @param {(report: object) => string[]} [cell.after]  more checks on the report (platform UI); their failures count too
 * @param {object} [options]
 * @param {Function} [options.judge]  the comparator (default: tests/e2e/parity5/cell.ts `judge`)
 * @returns {Promise<object>} the report, when the cell passes
 */
export async function expectParity(cell: any, { judge }: any = {}) {
  const { failures: before = [], after, ...input } = cell;
  const run = judge ?? (await loadJudge());
  const report = await run(input);
  const failures = [...before, ...report.failures];
  if (after) failures.push(...after(report));
  const v = verdictOf(report, failures);
  report.failures = failures;
  if (v.selftest) report.selftest = v.selftest;
  writeFileSync(join(input.dir, 'report.json'), JSON.stringify(report, null, 2));
  if (!v.ok) {
    const name = input.meta?.cell ?? input.variant;
    const head = v.mutation
      ? `parity5 ${input.platform} ${name}: self-test ${v.selftest}`
      : `parity5 ${input.platform} ${name}: ${failures.length} difference(s) from Chromium`;
    const lines = (v.mutation ? [] : failures).slice(0, 12).map((f) => `  - ${f}`);
    if (!v.mutation && failures.length > 12)
      lines.push(`  … ${failures.length - 12} more in ${join(input.dir, 'report.json')}`);
    throw new ParityError([head, ...lines, `  artifacts: ${input.dir}`].join('\n'), report);
  }
  return report;
}
