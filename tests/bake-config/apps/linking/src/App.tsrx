import { NativeModuleRegistry } from '@bake-native/octane';

export function App() @{
  <button onClick={() => NativeModuleRegistry.getEnforcing('Linking').openURL('https://example.com')}>Open</button>
}
