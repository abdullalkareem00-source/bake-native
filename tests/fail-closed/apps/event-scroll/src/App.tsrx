// expect: (none)
// Element scroll events are delivered on every target, and an inner scroll container's
// `scroll` event carries scrollTop / scrollLeft.

export function App() @{
  <div class="list" onScroll={() => {}}>List</div>
}
