// expect: element-unknown
// target: ios
// A swiftui-* tag the SwiftUI host has no component for (not in the kinds list of
// native-support.json, the host's registry): a build error, never drawn as its children.
import { Host, Text } from '@bake-native/octane/ui/swift-ui';

export function App() @{
  <Host matchContents>
    <swiftui-carousel spacing={8}>
      <Text>Hello</Text>
    </swiftui-carousel>
  </Host>
}
