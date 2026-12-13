// Example: the spec, the one source of truth for the implementations next to it. Write it first
// (names, JSON-like types, sync or async, error codes), then one implementation per target, then
// tests. bake build generates each language's contract (ExampleSpec) from it.
// docs/design/native-module-specs.md
//
//   import { Example } from '../native/example/Example.native';
//   Example.hello('Ada');                 // 'Hello, Ada'
//   await Example.later(250, 'done');     // 'done'
import { NativeModuleRegistry, type NativeModule } from '@bake-native/core';

export interface Example extends NativeModule {
  /** A constant, read once when the module is installed. */
  readonly version: string;
  /** Sync: runs on the JS thread and returns to JS directly. */
  hello(name: string): string;
  /** Async: returns a Promise; the implementation runs off the JS thread. */
  later(ms: number, value: string): Promise<string>;
}

export const Example = /* @__PURE__ */ NativeModuleRegistry.getEnforcing<Example>('Example');

declare module '@bake-native/core' {
  interface NativeModules {
    Example: Example;
  }
}
