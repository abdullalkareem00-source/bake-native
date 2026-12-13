import { defineConfig } from 'bake-native';

// The host picks the card with the `variant` root prop (UIKit order screen or SwiftUI activity
// screen), so the first render reads it: no baked first screen, and the first render gets the prop.
export default defineConfig({ targets: ['web', 'ios', 'android', 'mac', 'windows'], bake: false });
