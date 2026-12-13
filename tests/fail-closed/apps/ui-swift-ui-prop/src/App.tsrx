// expect: ui-swift-ui-prop
// target: ios
// Host's ignoreSafeArea (an @expo/ui prop) is not drawn by the SwiftUI host: a build error on
// every target, pointing at the ignoresSafeArea() modifier.
import { Host, Text } from '@bake-native/octane/ui/swift-ui';

export function App() @{
  <Host matchContents ignoreSafeArea="all">
    <Text>Hello</Text>
  </Host>
}
