// expect: first-screen-read
// bake: yes

export function App() @{
  const tip = ['Drink water', 'Stretch'][Math.floor(Math.random() * 2)];
  <p>{tip}</p>
}
