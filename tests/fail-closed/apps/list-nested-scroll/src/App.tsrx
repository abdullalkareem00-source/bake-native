// expect: list-nested-scroll
// List v0.1: the list follows the page scroll; inside an inner scroll container it fails
// closed (checked on the first commit).
import { List } from '@bake-native/octane';

export function App() @{
  <>
    <style>
      .pane { height: 300px; overflow-y: auto; }
    </style>
    <div class="pane">
      <List data={['a', 'b', 'c']} itemHeight={48} renderItem={({ item: s }) => <div>{s as string}</div>} />
    </div>
  </>
}
