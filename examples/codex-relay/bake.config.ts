import { defineConfig } from 'bake-native';

export default defineConfig({
  renderer: 'react',
  // Restore saved connections even when the user has not interacted yet.
  resumable: { idleMs: 50 },
  app: { name: 'Codex Relay', appId: 'com.gronstudio.codexrelay' },
  targets: ['web', 'ios', 'mac', 'android', 'windows'],
  fonts: ['geist'],
  permissions: {
    notifications: 'Notify when Codex finishes a run or needs approval.',
  },
});
