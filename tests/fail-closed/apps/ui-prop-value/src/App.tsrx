// expect: ui-prop-value
// target: android
// A literal value the prop does not take.
import { Column, Button } from '@bake-native/octane/ui';

export function App() @{
  <Column alignment="stretch">
    <Button label="Save" variant="filled" />
  </Column>
}
