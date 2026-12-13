import { defineConfig } from 'bake-native';

// The platforms this app ships on: bake build, bake check and bake dev use them when --target is not
// given, and refuse a target that is not listed. Docs: https://bake-native.com/docs/reference/config
export default defineConfig({
  renderer: '__RENDERER__',
  targets: __TARGETS__,
__APP_CONFIG__
__COMPILER__
__TEMPLATE_CONFIG__
});
