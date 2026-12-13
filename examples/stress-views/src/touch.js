// One captured pointer drives the marker, the tiles and the shockwave in both renderers.
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PX = 40;
const TAP_MS = 250;
const TAP_PX = 12;

export const touchHint = 'Drag to part the tiles · double tap for a shockwave';
export const touch = { down: false, id: -1, x: 0, y: 0 };
let stage;
let start;
let lastTap;

export function resetTouch() {
  touch.down = false;
  touch.id = -1;
  lastTap = undefined;
}

export function startTouch(e) {
  // The stage suppresses scrolling during capture. Measure once per press in viewport coordinates.
  stage = e.currentTarget.getBoundingClientRect();
  e.currentTarget.setPointerCapture(e.pointerId);
  touch.down = true;
  touch.id = e.pointerId;
  moveTouch(e);
  const { x, y } = touch;
  // A busy frame can delay delivery without changing the time between physical taps.
  const at = e.timeStamp;
  const shock = lastTap && at - lastTap.at < DOUBLE_TAP_MS && Math.hypot(x - lastTap.x, y - lastTap.y) < DOUBLE_TAP_PX;
  start = { x, y, at, shock };
  return shock;
}

export function moveTouch(e) {
  touch.x = e.clientX - stage.left;
  touch.y = e.clientY - stage.top;
}

export function endTouch(e) {
  resetTouch();
  if (e.type === 'pointercancel') return;

  const { x, y } = touch;
  const at = e.timeStamp;
  const moved = Math.hypot(x - start.x, y - start.y) >= TAP_PX;
  if (!moved && at - start.at < TAP_MS) lastTap = { x, y, at };
  const action = start.shock ? 'Shockwave' : moved ? 'Drag' : 'Touch';
  return action + ' ' + Math.round(x) + ', ' + Math.round(y) + ' · double tap for a shockwave';
}
