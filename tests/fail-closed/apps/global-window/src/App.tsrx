// expect: global-window

export function App() @{
  const w = window.innerWidth;
  <p>{'' + w}</p>
}
