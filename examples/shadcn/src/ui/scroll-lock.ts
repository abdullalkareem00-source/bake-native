// The page's scroll lock while a modal is open, as Radix's (react-remove-scroll): body's overflow
// is hidden until the last open modal closes, then put back. The same code runs on the web and on
// native targets (there `document.body` is the document's own body element: the core takes its
// overflow for the viewport and the host's page scroller stops taking the user's scrolls).
let locks = 0;
let before = '';

/** Locks the page scroll; returns the unlock (an effect's cleanup). */
export function lockPageScroll(): () => void {
  if (locks++ === 0) {
    before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--locks === 0) document.body.style.overflow = before;
  };
}
