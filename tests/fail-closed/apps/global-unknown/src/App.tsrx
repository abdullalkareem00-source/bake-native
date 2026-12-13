// expect: global-unknown

export function App() @{
  const x = someUndeclaredGlobal;
  <p>{'' + x}</p>
}
