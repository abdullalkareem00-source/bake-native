// expect: ui-component
// target: windows
// A component @bake-native/octane/ui does not have yet (an @expo/ui Universal name for a later release).
import { Host, List } from '@bake-native/octane/ui';

export function App() @{
  <Host>
    <List />
  </Host>
}
