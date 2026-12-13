import { defineConfig } from 'bake-native';

// Resolves bake-native from the repository, as a created app does from its own node_modules.
export default defineConfig({
  targets: ['web', 'ios'],
});
