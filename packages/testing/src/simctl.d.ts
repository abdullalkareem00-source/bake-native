import type { execFileSync } from 'node:child_process';

export declare function simctlArgs(...args: string[]): string[];

/** A private directory on the system volume (never under /Volumes) that captures go to first. */
export declare function captureDir(): string;

export interface SimctlScreenshotOptions {
  /** simctl arguments before the path, e.g. `['--display=1']`. */
  args?: string[];
  /** The app window in device px: on a simulator with several displays (iPhone Duo), picks the
   *  display of this size when `args` has no `--display`. */
  pixelSize?: [number, number];
  /** Kill an attempt after this many ms (default 30000). */
  timeoutMs?: number;
  /** Attempts in all when an attempt times out (default 2). */
  attempts?: number;
  /** Replaces `execFileSync` (tests). */
  exec?: typeof execFileSync;
}

/**
 * `xcrun simctl io <udid> screenshot` into the system temp directory, then copied to `out`.
 * A path on an external volume makes SimRenderServer wait on a TCC prompt; this never does.
 */
/** The display of `pixelSize` in simctl's "Cannot choose between N displays" error, or null. */
export declare function displayFor(error: unknown, pixelSize: [number, number]): string | null;

export interface SimctlDisplay {
  /** The `--display=<id>` value. */
  id: string;
  width: number;
  height: number;
}

/** The displays listed in simctl's "Cannot choose between N displays" error, or null. */
export declare function displaysIn(error: unknown): SimctlDisplay[] | null;

/** The simulator's displays: `[]` when it has one, else every display simctl lists (iPhone Duo). */
export declare function simctlDisplays(udid: string, options?: { exec?: typeof execFileSync }): SimctlDisplay[];

export declare function simctlScreenshot(udid: string, out: string, options?: SimctlScreenshotOptions): string;
