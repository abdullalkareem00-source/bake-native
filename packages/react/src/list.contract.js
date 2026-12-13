const props = [
  'data',
  'itemHeight',
  'renderItem',
  'keyExtractor',
  'recycleItems',
  'recycleViews',
  'initialCount',
  'overscan',
  'className',
  'style',
];
export const requiredListProps = ['data', 'itemHeight', 'renderItem'];

export function validateListProp(key, value) {
  if (!props.includes(key)) {
    const rewrite =
      key === 'getItemLayout'
        ? 'Pass a fixed itemHeight in px.'
        : key === 'extraData'
          ? 'Read the current props or state in your renderItem callback.'
          : key === 'initialNumToRender'
            ? 'Set initialCount to the number of rows to bake.'
            : `Use one fixed-height column in the page scroll with ${props.join(', ')}.`;
    throw new Error(`Unsupported List prop "${key}". ${rewrite}`);
  }
  if (value === undefined) return;
  if (key === 'itemHeight' && !(Number.isFinite(value) && value > 0)) {
    throw new Error('List itemHeight must be a positive finite number. Give every row the same height in px.');
  }
  if (key === 'overscan' && !(Number.isFinite(value) && value >= 0)) {
    throw new Error('List overscan must be a finite nonnegative number of viewports.');
  }
  if (key === 'initialCount' && !(Number.isSafeInteger(value) && value > 0)) {
    throw new Error('List initialCount must be a positive integer. Use a deterministic row count for the first frame.');
  }
  if ((key === 'renderItem' || key === 'keyExtractor') && typeof value !== 'function') {
    throw new Error(`List ${key} must be a function.`);
  }
  if (key === 'data' && !Array.isArray(value))
    throw new Error('List data must be an array. Use an empty array while data is loading.');
  if ((key === 'recycleItems' || key === 'recycleViews') && typeof value !== 'boolean')
    throw new Error(`List ${key} must be true or false.`);
  if (key === 'className' && typeof value !== 'string') throw new Error('List className must be a string.');
  if (key === 'style' && (value === null || typeof value !== 'object'))
    throw new Error('List style must be a style object or array.');
}
