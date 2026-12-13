// @ts-ignore -- bake-native/compiler is built into packages/cli/dist/compiler.js without .d.ts
import { constNumber } from 'bake-native/compiler';
import { requiredListProps, validateListProp } from '../src/list.contract.js';

export function checkReactList(tag, attrs, scope, literal, report) {
  const initializer = (id) => scope.at(id).values.get(id.name);
  for (const key of requiredListProps) {
    if (!attrs.some((a) => a.name === key))
      report(tag, 'list-prop-required', `List requires ${key}. Pass ${key} explicitly.`, key);
  }
  for (const { name: key, node, value } of attrs) {
    if (!key) {
      report(node, 'markup-spread', `Pass props to <List> explicitly so the build can check their names.`);
      continue;
    }
    if (key === 'key') continue;
    let declared = value;
    const seen = new Set();
    while (declared?.type === 'Identifier' && !seen.has(declared)) {
      seen.add(declared);
      declared = initializer(declared);
    }
    if (key === 'renderItem') {
      const info = declared?.params?.[0];
      for (const entry of info?.properties ?? []) {
        if (entry.type !== 'Property') continue;
        const field = entry.key.name ?? entry.key.value;
        if (!['item', 'index'].includes(field)) {
          report(
            entry,
            'list-render-item',
            `List renderItem supplies item and index. Render the row and its separator inside that fixed-height item.`,
            field,
          );
        }
      }
    }
    let input = literal(declared);
    if (declared?.type === 'ArrayExpression') input = [];
    if (declared?.type === 'ObjectExpression') input = {};
    if (['itemHeight', 'overscan', 'initialCount'].includes(key)) {
      input = constNumber(value, initializer);
      if (input === undefined) {
        report(
          node,
          key === 'itemHeight' ? 'list-variable-height' : 'list-window',
          `Use a numeric literal or local constant for List.${key} so the build can lay out the first frame.`,
          key,
        );
        continue;
      }
    }
    try {
      validateListProp(key, input);
    } catch (e) {
      report(node, key === 'itemHeight' ? 'list-variable-height' : 'list-prop', e.message, key);
    }
  }
}
