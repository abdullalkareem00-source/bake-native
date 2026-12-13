// Keep Radix's event helper without pulling in browser-only window and document helpers.
// Since primitive 1.2.1, Radix dialogs import hideOthers from here instead of aria-hidden.
export { hideOthers } from './aria-hidden.js';

export const canUseDOM = false;

export function composeEventHandlers(originalEventHandler, ourEventHandler, { checkForDefaultPrevented = true } = {}) {
  return function handleEvent(event) {
    originalEventHandler?.(event);
    if (checkForDefaultPrevented === false || !event || !event.defaultPrevented) return ourEventHandler?.(event);
  };
}
