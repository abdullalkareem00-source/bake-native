// expect: element-image
// SVG <image> waits for the <img> asset pipeline.

export function App() @{
  <svg viewBox="0 0 10 10"><image href="logo.png" width="10" height="10" /></svg>
}
