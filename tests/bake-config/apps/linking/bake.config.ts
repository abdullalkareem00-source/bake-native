import { defineConfig } from 'bake-native';

// The Linking module (native/linking, bake add linking) implements iOS and not Android: bake check
// fails on android alone.
export default defineConfig({
  targets: ['ios', 'android'],
});
