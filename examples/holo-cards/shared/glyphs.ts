import type { Affinity } from './creatures';

export const GLYPH_PATHS: Record<Affinity, readonly string[]> = {
  ember: ['M3 9.5 L8 5 L13 9.5', 'M3 13.5 L8 9 L13 13.5', 'M5 5.5 L8 2.5 L11 5.5'],
  tide: ['M2 6 Q5 2.5 8 6 Q11 9.5 14 6', 'M2 11 Q5 7.5 8 11 Q11 14.5 14 11'],
  grove: ['M4 14 L4 8', 'M8 14 L8 3', 'M12 14 L12 6'],
  volt: ['M5 2 L11 7 L6 9 L12 14'],
  umbra: ['M2 8 Q8 2 14 8 Q8 14 2 8 Z', 'M8 6.5 L8 9.5'],
  prism: ['M8 2.5 L14 13 L2 13 Z', 'M8 2.5 L8 13'],
};
