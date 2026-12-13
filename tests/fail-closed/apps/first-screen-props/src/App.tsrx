// expect: first-screen-read
// bake: yes
import { host } from '@bake-native/octane';

export function App() @{
  const name = host.props.name ?? 'there';
  <p>{'Hi ' + name}</p>
}
