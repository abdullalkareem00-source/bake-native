// expect: (none)
// target: windows
import { locale, setLocale } from '@bake-native/octane';

export function App() @{
  const reset = () => {
    if (import.meta.env.BAKE_TARGET === 'mac') setLocale(null);
  };
  <button onClick={reset}>{locale()}</button>
}
