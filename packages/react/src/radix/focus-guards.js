// @radix-ui/react-focus-guards on native targets. The published module puts sentinel <span>s at
// the edges of document.body so focus events fire when focus leaves the page. The core's focus
// model has no such edge.
export function useFocusGuards() {}
export function FocusGuards(props) {
  return props.children;
}
export { FocusGuards as Root };
