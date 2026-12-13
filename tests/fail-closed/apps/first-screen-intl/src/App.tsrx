// expect: first-screen-read
// target: ios
// bake: yes

export function App() @{
  const price = new Intl.NumberFormat('en', { style: 'currency', currency: 'USD' }).format(12);
  <p>{price}</p>
}
