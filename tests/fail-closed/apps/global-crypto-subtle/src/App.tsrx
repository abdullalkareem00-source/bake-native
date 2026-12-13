// expect: global-crypto-subtle

export function App() @{
  const digest = () => crypto.subtle.digest('SHA-256', new Uint8Array(4));
  <button onClick={digest}>Hash</button>
}
