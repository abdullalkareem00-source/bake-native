// expect: ui-prop
// target: windows
// A prop the component does not take in @bake-native/octane/ui (an @expo/ui prop for a later release).
import { Button } from '@bake-native/octane/ui';

export function App() @{
  <Button label="Save" modifiers={[]} onPress={() => {}} />
}
