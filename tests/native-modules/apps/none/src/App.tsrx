// modules: (none)
// Mentions a module without calling it: nothing is linked.
import { NativeModuleRegistry } from '@bake-native/octane';

export const unused = () => NativeModuleRegistry;

export function App() @{
  <p>{'No modules'}</p>
}
