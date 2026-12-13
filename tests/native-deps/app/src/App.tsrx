import { useEffect } from 'octane';
import { NativeModuleRegistry } from '@bake-native/octane';

export function App() @{
  useEffect(() => { NativeModuleRegistry.getEnforcing('Core').ping(); }, []);
  <p>{'native deps'}</p>
}
