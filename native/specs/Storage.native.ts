import type { NativeModule } from '@bake-native/core';

/**
 * JSON values kept across launches, per scope (not for secrets).
 * @throws E_ARGUMENT the value is not JSON-serializable
 */
export interface Storage extends NativeModule {
  /** The value stored under `key`, or null. */
  get(key: string): unknown;
  /** Stores `value` (JSON-serializable) under `key`. */
  set(key: string, value: unknown): void;
  /** Removes `key`. */
  remove(key: string): void;
  /** Every stored key, sorted. */
  keys(): string[];
}
