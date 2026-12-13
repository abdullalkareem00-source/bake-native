// expect: module-haptics
// The Haptics module in native/haptics (bake add haptics) has no Windows implementation (Windows has
// no haptics API for apps): a Windows build that calls it fails closed at the call.
import { NativeModuleRegistry } from '@bake-native/octane';

export function App() @{
  <button onClick={() => { NativeModuleRegistry.getEnforcing('Haptics').impact('light'); }}>Tap</button>
}
