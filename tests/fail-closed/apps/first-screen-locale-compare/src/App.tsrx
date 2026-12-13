// expect: first-screen-read
// target: ios
// bake: yes

export function App() @{
  const names = ['Émile', 'Zoe', 'adam'].sort((a, b) => a.localeCompare(b));
  <p>{names.join(', ')}</p>
}
