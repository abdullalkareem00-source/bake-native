// Rule 1: trackable reads, pure calls, copies before sorting, impure work in handlers / setup.
// expect: (none)
import { useState } from 'octane';

const LABELS = ['a', 'b'];
function label(i) { return LABELS[i % LABELS.length].toUpperCase(); }

export function App(props) @{
  const [items, setItems] = useState(() => [3, 1, 2]);
  const [seed] = useState(() => Math.random());
  let total = 0;
  for (const i of items) total += i;
  const sorted = [...items].sort();

  <div onClick={() => setItems([...items, Date.now()])} ref={(el) => { el.dataset.x = String(Math.random()); }}>
    <p>{seed}</p>
    <p>{total}</p>
    <p>{sorted.join(',')}</p>
    <p>{items.slice().reverse().join(',')}</p>
    <p>{label(items.length)}</p>
    <p>{typeof window === 'undefined' ? 'native' : 'web'}</p>
    <p>{props.title ?? 'untitled'}</p>
    <p>{items.map((n) => n * 2).join(' ')}</p>
    <Child format={(n) => n + ':' + Math.random()} />
  </div>
}

function Child(props) @{
  <span>{props.format(1)}</span>
}
