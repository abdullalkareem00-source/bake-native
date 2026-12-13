import { createStyleEngine, passesThrough, validateStyleProperty } from '@bake-native/core/host';
import { checked } from './checked.js';

export { passesThrough, validateStyleProperty };

const engine = createStyleEngine(checked);

export const StyleSheet = engine.StyleSheet;
export const styleKind = engine.styleKind;
export const hostStyle = engine.hostStyle;
