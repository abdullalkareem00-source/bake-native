// expect: first-screen-read
// bake: yes
// Three reads in one first render, one of them in a child component: one bake reports them all.
import { host } from '@bake-native/octane';

function Greeting() @{
  const name = host.props.name ?? 'there';
  <p>{'Hi ' + name}</p>
}

export function App() @{
  const tip = ['Drink water', 'Stretch'][Math.floor(Math.random() * 2)];
  const year = new Date(Date.now()).getFullYear();
  <main>
    <Greeting />
    <p>{tip + ' · ' + year}</p>
  </main>
}
