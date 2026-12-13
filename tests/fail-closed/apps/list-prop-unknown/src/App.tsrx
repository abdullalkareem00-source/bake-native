// expect: list-prop-unknown
// List v0.1: a prop List does not know (sticky section headers are v0.2) fails closed.
import { List } from '@bake-native/octane';

export function App() @{
  <List data={['a', 'b']} itemHeight={48} stickyHeaderIndices={[0]} renderItem={({ item: s }) => <div>{s as string}</div>} />
}
