// The source rewrite that merges the runtime modules into one (mergeSource): every import of a
// merged module goes, whatever attribute it carries; other imports stay.
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { mergeSource } from './build.ts';

const merged = '// (merged into this module)';

test('an @_spi import of a merged module is merged', () => {
  assert.equal(mergeSource('@_spi(Testing) import BakeNativeApple\n', 'BakeNativeKit'), `${merged}\n`);
});

test('an @_exported import of a merged module is merged', () => {
  assert.equal(mergeSource('@_exported import BakeNativeCore\n', 'BakeNativeKit'), `${merged}\n`);
});

test('a plain import of a merged module is merged', () => {
  assert.equal(mergeSource('  import BakeNativeApple\n', 'BakeNativeKit'), `${merged}\n`);
});

test('a system import stays', () => {
  assert.equal(
    mergeSource('import UIKit\n@_spi(Testing) import SwiftUI\n', 'BakeNativeKit'),
    'import UIKit\n@_spi(Testing) import SwiftUI\n',
  );
});
