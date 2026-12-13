import { useState } from 'octane';
import { List } from '@bake-native/octane';

const N = 5000;
const initial = Array.from({ length: N }, (_, i) => ({ id: i, label: 'Row ' + i, value: i }));

function Row(props) @{
  <>
    <style>
      .row { display: flex; justify-content: space-between; align-items: center; height: 48px; padding: 0 12px; border-bottom: 1px solid #eee; box-sizing: border-box; }
    </style>
    <div class="row" data-index={props.index}>
      <span class="label">{props.item.label as string}</span>
      <span class="value">{String(props.item.value)}</span>
    </div>
  </>
}

export function App() @{
  const [items, setItems, getItems] = useState(initial);
  const [bounded, setBounded] = useState(false);
  <>
    <style>
      .page { display: flex; flex-direction: column; font-family: system-ui; }
      .bar { display: flex; gap: 8px; padding: 8px 12px; }
      .label { font-weight: 500; }
      .value { color: #666; }
    </style>
    <main class="page">
      <div class="bar">
        <button onClick={() => setItems(getItems().map((r) => ({ ...r, value: r.value + 1 })))}>all</button>
        <button onClick={() => setItems(getItems().map((r, i) => (i === 0 ? { ...r, value: r.value + 1 } : r)))}>first</button>
        <button onClick={() => setBounded(!bounded)}>toggle height</button>
      </div>
      <List
        data={items}
        itemHeight={48}
        style={bounded ? { height: 240 } : undefined}
        renderItem={({ item, index }) => <Row item={item} index={index} />}
      />
    </main>
  </>
}
