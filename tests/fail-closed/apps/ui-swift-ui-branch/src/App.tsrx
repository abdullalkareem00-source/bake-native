// expect: (none)
// target: windows
// The way out on other targets: render the SwiftUI screen only in a template branch on
// BAKE_TARGET. The branch is dead in the Windows bundle, so no SwiftUI component is rendered
// there, and the Universal component takes its place.
import { Host, Toggle } from '@bake-native/octane/ui/swift-ui';
import { Switch } from '@bake-native/octane/ui';

const APPLE = import.meta.env.BAKE_TARGET === 'ios' || import.meta.env.BAKE_TARGET === 'mac';

export function App() @{
  @if (APPLE) {
    <Host matchContents>
      <Toggle label="On" isOn onIsOnChange={() => {}} />
    </Host>
  } @else {
    <Switch label="On" value onValueChange={() => {}} />
  }
}
