// expect: (none)
// target: web
// On the web the SwiftUI components render HTML approximations (flex stacks, <button>, <input>):
// @bake-native/octane/ui/swift-ui builds for the web.
import { Host, VStack, Text, Toggle } from '@bake-native/octane/ui/swift-ui';

export function App() @{
  <Host matchContents>
    <VStack spacing={8}>
      <Text>Hello</Text>
      <Toggle label="On" isOn onIsOnChange={() => {}} />
    </VStack>
  </Host>
}
