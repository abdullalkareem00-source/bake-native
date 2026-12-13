// expect: element-filter
// SVG filters are not drawn.

export function App() @{
  <svg viewBox="0 0 10 10"><filter id="f" /><circle cx="5" cy="5" r="4" /></svg>
}
