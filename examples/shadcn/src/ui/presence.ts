// Radix Presence on every target: an element that closes stays mounted with data-state="closed"
// (its exit animation class) until that animation ends, then leaves the tree. Radix decides by
// reading the computed `animation-name` (getComputedStyle, which native targets do not have);
// here the component names its exit animation, and the element that runs it (the one that ends
// last) takes `onAnimationEnd`. Native delivers animationend to that element only; on the web it
// bubbles, so the name is checked.
//
// The component keeps the state (hooks stay in the .tsrx component):
//   const [mounted, setMounted] = useState(props.open);
//   useEffect(() => { if (props.open) setMounted(true); }, [props.open]);
//   const p = presence(props.open, mounted, setMounted, 'bake-fade-out');

/** `present`: render the element; `state`: its data-state; `onAnimationEnd`: on the element
 *  whose `exit` animation ends last. */
export function presence(open: boolean, mounted: boolean, setMounted: (m: boolean) => void, exit: string) {
  return {
    present: open || mounted,
    state: open ? 'open' : 'closed',
    onAnimationEnd: (e: { animationName?: string }) => {
      if (!open && e.animationName === exit) setMounted(false);
    },
  };
}
