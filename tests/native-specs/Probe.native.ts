import type { Int, NativeModule, Unsubscribe } from '@bake-native/core';

/** A point with an optional label. */
export interface Point {
  x: number;
  y: number;
  label?: string;
}

export type Shape = 'circle' | 'square' | 'not-a-shape';

/** Every kind of field. */
export interface Drawing {
  shape: Shape;
  points: Point[];
  tags: Record<string, Int>;
  extra: unknown;
  note: string | null;
  /** Optional and of any type: it may be left out. */
  meta?: unknown;
}

/** A tagged union: each case has its own fields, `type` tells which. */
export type Change =
  | { type: 'started' }
  | { type: 'moved'; to: Point; by?: Int }
  | { type: 'failed'; reason: string; shape: Shape | null };

/** Tagged unions as fields: nullable and in an array. */
export interface ChangeLog {
  last: Change | null;
  changes: Change[];
}

/**
 * The generator's golden: every type the spec allows, on every host.
 * @throws E_PROBE a test failure
 */
export interface Probe extends NativeModule {
  /** A constant. */
  readonly version: string;
  /** Sync, with an optional parameter. */
  add(a: number, b?: number): number;
  /** Integers. */
  count(items: string[]): Int;
  /** A record in, a record out. */
  move(p: Point, dx: Int): Point;
  /** Nested records, enums, maps and unknown. */
  echo(d: Drawing): Drawing;
  /** Nullable. */
  find(name: string | null): Shape | null;
  /** Nothing back. */
  ping(): void;
  /** Async. */
  later(ms: number, value: string): Promise<string>;
  /** Async, nothing back, an error. */
  fail(code: string): Promise<void>;
  /** A tagged union in, a tagged union out. */
  apply(change: Change): Change;
  /** Tagged unions in a record. */
  replay(log: ChangeLog): ChangeLog;
  /** A tagged union as an event's value. */
  onChange(listener: (change: Change) => void): Unsubscribe;
}
