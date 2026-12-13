// expect: ui-swift-ui-target
// target: windows
import { Host, Toggle } from '@bake-native/octane/ui/swift-ui';

export function App() @{
  <Host matchContents>
    <Toggle label="On" isOn onIsOnChange={() => {}} />
  </Host>
}
