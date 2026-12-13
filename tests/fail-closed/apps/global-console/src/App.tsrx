// expect: global-console

export function App() @{
  console.table([1, 2]);
  <p>Hi</p>
}
