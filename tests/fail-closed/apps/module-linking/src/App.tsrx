// expect: module-linking
// target: android
// The Linking module in native/linking (bake add linking) has no Android implementation: an Android
// build that calls it fails closed at the spec.
import { NativeModuleRegistry } from '@bake-native/octane';

export function App() @{
  <button onClick={() => { NativeModuleRegistry.getEnforcing('Linking').openURL('https://example.com'); }}>Open</button>
}
