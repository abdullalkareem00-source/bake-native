// expect: svg-css
// A CSS transform on an SVG element is not drawn (the transform attribute is).

export function App() @{
  <svg viewBox="0 0 10 10"><rect width="4" height="4" style="transform: rotate(10deg)" /></svg>
}
