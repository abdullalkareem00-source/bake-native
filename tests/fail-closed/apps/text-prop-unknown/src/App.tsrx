// expect: text-prop-unknown
// Only View takes a ref (its ViewRef: setTransform, setOpacity). A ref on Text fails closed.
import { useRef } from 'octane';
import { Text } from '@bake-native/octane';

export function App() @{
  const label = useRef(null);
  <Text ref={label}>Hello</Text>
}
