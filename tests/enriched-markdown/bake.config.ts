import { defineConfig } from 'bake-native';

export default defineConfig({
  renderer: 'react',
  targets: ['web', 'ios', 'mac', 'android', 'windows'],
  fonts: ['geist'],
});
