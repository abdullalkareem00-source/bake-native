import type { NativeModule } from '@bake-native/core';

/**
 * Greets from the host's screen. The example hosts implement it (examples/android GreetingModule.kt,
 * examples/windows src/greeting.rs) and pass it to the generated `BakeNativeBundleModules.root(...)`.
 */
export interface Greeting extends NativeModule {
  /** "Hello, <name>, from <the host's screen>". */
  hello(name: string): string;
}
