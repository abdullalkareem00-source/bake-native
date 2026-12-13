export const INITIAL_COUNT = 2400;

// A full grid blocks UIKit's push before the first frame. Interleave rows so each
// group contributes to the whole picture during the existing scatter animation.
export function tileGroups(cells, n) {
  if (import.meta.env.BAKE_TARGET !== 'ios' || n !== INITIAL_COUNT) return [cells.slice(0, n)];
  const perFrame = 100;
  const groups = n / perFrame;
  return Array.from({ length: groups }, (_, j) => Array.from({ length: perFrame }, (_, i) => cells[i * groups + j]));
}

export function revealTiles(groups, show) {
  if (groups.length === 1) return;
  // The baked frame already contains the first group.
  let visible = 1;
  const step = () => {
    show(++visible);
    if (visible < groups.length) frame = requestAnimationFrame(step);
  };
  let frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}
