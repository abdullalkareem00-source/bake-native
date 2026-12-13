import { registerWebModule } from '@bake-native/core';

registerWebModule('Hinge', {
  isAvailable: () => false,
  getState: () => null,
  onChange: () => () => {},
});
