// expect: global-navigator

export function App() @{
  const ua = globalThis.navigator.userAgent;
  <p>{ua}</p>
}
