// modules: (none)
// A call inside a web-only branch is removed from native bundles.
import { NativeModuleRegistry } from '@bake-native/octane';

const WEB = import.meta.env.BAKE_TARGET === 'web';

export function App() @{
  <button onClick={() => { if (WEB) NativeModuleRegistry.getEnforcing('Clipboard').writeText('hi'); }}>Copy</button>
}
