// expectParity: the parity5 verdict (a native host against Chromium) as one e2e step. See parity.ts.

export interface ParityDump {
  dump: any;
  png: string;
}

export interface ParityCell {
  /** Artifacts directory of the cell (report.json, captures, diffs). */
  dir: string;
  /** ios | mac | windows | android */
  platform: string;
  /** parity5 variant (maybe a mutated one, a self-test cell). */
  variant: string;
  /** Post-hydration dump and PNG; `dump2` / `png2` the same taken again (determinism, noise floor). */
  hydrated: ParityDump & { dump2?: any; png2?: string };
  /** The held snapshot frame, when the host has one. */
  snapshot?: ParityDump;
  innerScroll?: Record<string, [number, number]>;
  /** Interactions to replay in Chromium before comparing the hydrated screen. */
  actions?: Array<{ tap?: string; focus?: string; fill?: string; value?: string; key?: string }>;
  expectViewport?: [number, number];
  meta?: Record<string, unknown>;
  /** Failures the caller found before judging (adoption check, host errors, ...). */
  failures?: string[];
  /** More checks on the report (platform UI baselines); their failures count too. */
  after?: (report: ParityReport) => string[];
}

export interface ParityReport {
  platform: string;
  variant: string;
  failures: string[];
  notes: string[];
  caught?: { what: string; caught: boolean }[];
  selftest?: string;
  [key: string]: unknown;
}

export interface ParityVerdict {
  ok: boolean;
  /** A self-test cell: passes when every injected difference was caught. */
  mutation: boolean;
  failures: string[];
  selftest: string | null;
}

export class ParityError extends Error {
  report: ParityReport;
}

export function verdictOf(report: ParityReport, failures?: string[]): ParityVerdict;

/** Judges the cell with parity5's comparator and throws a ParityError unless it passes. */
export function expectParity(
  cell: ParityCell,
  options?: { judge?: (cell: any) => Promise<ParityReport> },
): Promise<ParityReport>;
