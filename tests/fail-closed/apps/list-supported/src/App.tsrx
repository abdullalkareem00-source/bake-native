// expect: (none)
// List v0.1: a List of rows of one fixed height (a build-time constant) in the page
// scroll builds clean.
import { List } from '@bake-native/octane';

const ROW = 40;
const items = Array.from({ length: 10000 }, (_, i) => 'Row ' + i);

function Row(props) @{
  <div class="row">{props.label as string}</div>
}

export function App() @{
  <>
    <style>
      .row { height: 40px; box-sizing: border-box; padding: 0 12px; }
    </style>
    <main>
      <List data={items} itemHeight={ROW + 8} overscan={1} renderItem={({ item: s }) => <Row label={s} />} />
    </main>
  </>
}
