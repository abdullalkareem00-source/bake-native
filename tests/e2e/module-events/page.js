// The test page: a module with an event, implemented for the web as an app's `<Module>.web.ts` is
// (onTick(emit) returns its own unsubscribe), reached through native.Ticker as an app calls it.
import { NativeModuleRegistry, registerWebModule } from '@bake-native/core';

const log = (globalThis.eventLog = []);
let count = 0;
registerWebModule('Ticker', {
  emitted: () => count,
  onTick(emit) {
    log.push('subscribe');
    const id = setInterval(() => emit({ n: ++count, source: 'web' }), 50);
    return () => {
      log.push('unsubscribe');
      clearInterval(id);
    };
  },
});

globalThis.Ticker = NativeModuleRegistry.getEnforcing('Ticker');
