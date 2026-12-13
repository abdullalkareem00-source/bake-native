// Host capabilities shared by authoring adapters. This entry is loaded by build tools only.
export { parseSync } from '@tsrx/oxc/parser';
export {
  checkElement,
  checkImageSourceSyntax,
  checkSafeAreaEdgesSyntax,
  constNumber,
  decodeMappings,
  lineStartsOf,
  patternNames,
  styleCss,
  SUPPORT,
  VIEW_ELEMENTS,
} from './fail-closed.ts';
export { UI_COMPONENTS, UI_SWIFT_STYLE_KEYS } from './ui-scope.js';
export { viewClientParts, viewDeclarations } from './native-views.ts';
