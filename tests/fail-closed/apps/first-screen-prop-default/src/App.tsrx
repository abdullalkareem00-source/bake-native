// expect: first-screen-read
// bake: yes
// A root prop without a default: the baked first screen renders without the host's props.

export function App({ name, count = 0 }) @{
  <p>{'Hi ' + name + ' · ' + count}</p>
}
