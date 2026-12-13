// expect: first-screen-read
// bake: yes
// The root's props read whole: the key the first render reads has no default.

export function App(props) @{
  <p>{'Hi ' + props.name}</p>
}
