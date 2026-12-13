// __NAME__: the spec, the one source of truth for the implementations next to it. Write it first
// (names, JSON-like types, sync or async, error codes), then one implementation per target, then
// tests. bake build generates each language's contract (__NAME__Spec) from it.
// docs/design/native-module-specs.md
//
//   import { __NAME__ } from '../native/__KEBAB__/__NAME__.native';
//   __NAME__.hello('Ada');                 // 'Hello, Ada'
//   await __NAME__.later(250, 'done');     // 'done'
import { NativeModuleRegistry, type NativeModule } from '@bake-native/core';

export interface __NAME__ extends NativeModule {
  /** A constant, read once when the module is installed. */
  readonly version: string;
  /** Sync: runs on the JS thread and returns to JS directly. */
  hello(name: string): string;
  /** Async: returns a Promise; the implementation runs off the JS thread. */
  later(ms: number, value: string): Promise<string>;
}

export const __NAME__ = /* @__PURE__ */ NativeModuleRegistry.getEnforcing<__NAME__>('__NAME__');

declare module '@bake-native/core' {
  interface NativeModules {
    __NAME__: __NAME__;
  }
}
