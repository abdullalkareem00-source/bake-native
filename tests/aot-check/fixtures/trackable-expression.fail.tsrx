// Rule 1 (aot-trackable-expression): every template position below leaves the AOT path.
// expect: aot-trackable-expression 17 18 19 20 21 22 23 24 25 26
import { useState } from 'octane';

let renders = 0;
export function bump() { renders++; }

function stamp(label) {
  return label + ':' + Math.random();
}

export function App() @{
  const [items, setItems] = useState([3, 1, 2]);
  let clicks = 0;

  <div onClick={() => { clicks++; setItems([...items]); }}>
    <p>{Math.random()}</p>
    <p title={String(Date.now())}>{'now'}</p>
    <p>{new Date()}</p>
    <p>{items.sort().join(',')}</p>
    <p>{stamp('a')}</p>
    <p>{renders}</p>
    <p>{clicks}</p>
    <p>{window.innerWidth}</p>
    <p>{console.log('render')}</p>
    @if (items.push(4) > 0) {
      <span>{'x'}</span>
    }
  </div>
}
