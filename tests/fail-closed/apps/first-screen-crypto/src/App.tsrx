// expect: first-screen-read
// bake: yes

export function App() @{
  const id = crypto.randomUUID();
  <p>{id}</p>
}
