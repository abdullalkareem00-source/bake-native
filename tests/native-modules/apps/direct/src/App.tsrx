// modules: Clipboard
// A direct call of the native module (@bake-native/octane) needs it linked too.
import { NativeModuleRegistry } from '@bake-native/octane';

export function App() @{
  <button onClick={() => { NativeModuleRegistry.getEnforcing('Clipboard').writeText('hi'); }}>Copy</button>
}
