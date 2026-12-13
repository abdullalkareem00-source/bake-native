// expect: ui-prop
// target: web
// The scope holds on the web too: the same source must build for every target.
import { Slider } from '@bake-native/octane/ui';

export function App() @{
  <Slider value={0.5} steps={4} />
}
