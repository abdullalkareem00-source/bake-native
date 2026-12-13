import { defineConfig } from 'bake-native';

export default defineConfig({
  targets: ['web', 'ios', 'mac', 'android', 'windows'],
  fonts: [
    { family: 'Geist', src: './src/fonts/Geist-Regular.ttf', weight: 400 },
    { family: 'Geist', src: './src/fonts/Geist-Medium.ttf', weight: 500 },
    { family: 'Geist', src: './src/fonts/Geist-SemiBold.ttf', weight: 600 },
  ],
});
