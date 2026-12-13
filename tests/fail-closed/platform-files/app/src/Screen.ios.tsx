import { Host, Text } from '@bake-native/react/ui/swift-ui';

// SwiftUI is iOS and macOS only: the Android, Windows and web bundles must not see this file.
export function Screen() {
  return (
    <div>
      <p>platform-file[ios]</p>
      <Host matchContents>
        <Text>SwiftUI</Text>
      </Host>
    </div>
  );
}
