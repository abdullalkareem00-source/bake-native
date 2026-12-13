// expect: (none)
// target: android
import { setLocale } from '@bake-native/octane';

export function App() @{
  <button onClick={() => setLocale(null)}>Reset language</button>
}
