// StoreReview on the web: browsers have no store rating prompt. isAvailable() is false and
// requestReview() rejects with E_UNAVAILABLE. Spec: StoreReview.native.ts.
import { registerWebModule } from '@bake-native/core';
import type { StoreReview } from './StoreReview.native';

const web: StoreReview = {
  async isAvailable() {
    return false;
  },
  async requestReview() {
    throw Object.assign(new Error('StoreReview.requestReview: the web has no store rating prompt (isAvailable() is false)'), { code: 'E_UNAVAILABLE' });
  },
};

registerWebModule('StoreReview', web);
