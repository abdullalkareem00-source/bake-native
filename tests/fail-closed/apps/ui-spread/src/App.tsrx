// expect: ui-spread
// target: windows
// A spread onto a Universal component: its keys cannot be checked at build time.
import { Switch } from '@bake-native/octane/ui';

const props = { value: true, label: 'Wi-Fi' };

export function App() @{
  <Switch {...props} />
}
