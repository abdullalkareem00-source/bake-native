import { PNG } from 'pngjs';
import { comparePixels as compare } from '../../../packages/cli/internal/verify-compare.ts';

export { compareRects, DEFAULTS } from '../../../packages/cli/internal/verify-compare.ts';

type CompareRest = Parameters<typeof compare> extends [any, ...infer R] ? R : any[];

export function comparePixels(...args: CompareRest) {
  return compare(PNG, ...args);
}
