// expect: (none)
// target: ios
// Named and namespace imports from SwiftUI can be used on the same screen.
import { Host, VStack, Text } from '@bake-native/octane/ui/swift-ui';
import * as SwiftUI from '@bake-native/octane/ui/swift-ui';

export function App() @{
  <Host matchContents>
    <VStack spacing={8}>
      <Text>Hello</Text>
      <SwiftUI.Toggle label="On" isOn onIsOnChange={() => {}} />
    </VStack>
  </Host>
}
