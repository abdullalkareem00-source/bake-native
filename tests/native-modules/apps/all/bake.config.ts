import { defineConfig } from 'bake-native';

// Every target: bake add copies each one's implementation of the registry modules.
export default defineConfig({ targets: ['web', 'ios', 'mac', 'android', 'windows'] });
