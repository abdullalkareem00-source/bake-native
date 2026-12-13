// expect: svg-css
// An app rule that gives an SVG element CSS the renderer does not draw (checked on the
// first commit).

export function App() @{
  <>
  <svg viewBox="0 0 10 10"><circle class="dot" cx="5" cy="5" r="4" /></svg>
  <style>
    .dot { fill: red; transform: rotate(10deg); }
  </style>
  </>
}
