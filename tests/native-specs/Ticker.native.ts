import type { Int, NativeModule, Unsubscribe } from '@bake-native/core';

/** One tick. */
export interface Tick {
  n: Int;
  source: string;
}

/**
 * The events golden for the Apple host tests (NativeModuleEventTests): an event with a value, one
 * with a record and one without a value, next to an ordinary member.
 */
export interface Ticker extends NativeModule {
  /** How many values were emitted. */
  emitted(): Int;
  /** Each count. */
  onCount(listener: (n: Int) => void): Unsubscribe;
  /** Each tick, as a record. */
  onTick(listener: (tick: Tick) => void): Unsubscribe;
  /** A signal without a value. */
  onPing(listener: () => void): Unsubscribe;
}

declare module '@bake-native/core' {
  interface NativeModules {
    Ticker: Ticker;
  }
}
