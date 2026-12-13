// expect: (none)
// target: windows
// The same styles build on web and Windows, where @bake-native/octane/ui is elements and CSS.
import { Host, Column, Text } from '@bake-native/octane/ui';

export function App() @{
  <Host style={{ padding: '16px' }}>
    <Column spacing={8} style={{ padding: '8px 12px', margin: 4 }}>
      <Text style={{ maxWidth: '300px' }}>Fits</Text>
      <Text style={{ width: '50%' }}>Half</Text>
    </Column>
  </Host>
}
