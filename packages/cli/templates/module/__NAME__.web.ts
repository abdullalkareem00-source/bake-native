// __NAME__ on the web, with the browser's own APIs. Spec: __NAME__.native.ts next to this file:
// the object is typed by it, so a member the spec has and this lacks is a type error. The web
// build loads it before the app.
import { registerWebModule } from '@bake-native/core';
import type { __NAME__ } from './__NAME__.native';

const web: __NAME__ = {
  version: '1.0',
  hello: (name) => `Hello, ${name}`,
  later: (ms, value) => new Promise((resolve) => setTimeout(() => resolve(value), Math.max(ms, 0))),
};

registerWebModule('__NAME__', web);
