import { useState } from 'octane';

// Every button flips one piece of state; bake-bench --verify --random clicks them in random order
// and compares the incremental result with a full restyle + layout after each click.
const N = 6;

export function App() @{
  const [on, setOn] = useState([false, false, false, false, false, false]);
  const [blockSpan, setBlockSpan] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [extra, setExtra] = useState(false);
  const [order, setOrder] = useState([0, 1, 2, 3, 4, 5]);
  const [text, setText] = useState('short');
  const [wide, setWide] = useState(false);
  const [flip, setFlip] = useState(false);

  <>
    <style>
      .fx { display: flex; flex-direction: column; gap: 6px; padding: 10px; font-family: system-ui; }
      .bar { display: flex; flex-wrap: wrap; gap: 4px; }
      .b { padding: 2px 6px; border: 1px solid #999; border-radius: 4px; background: #eee; }
      .items { display: flex; flex-direction: column; }
      .item { padding: 4px; color: #333; }
      .item.on { font-weight: 700; }
      .item.on + .item { color: #c00; background: #fee; }
      .item.on ~ .item { border-left: 3px solid #36c; }
      .item:nth-child(odd) { padding-left: 10px; }
      .item:first-child { margin-top: 4px; }
      .para { font-size: 14px; }
      .span-block { display: block; color: #070; }
      .gone { display: none; }
      .wide { width: 300px; }
      .narrow { width: 120px; }
      .row { display: flex; gap: 8px; }
      .tag { background: #def; padding: 2px; }
      .grads { display: flex; flex-wrap: wrap; gap: 8px; }
      .g { width: 120px; height: 60px; }
      .g1 { background: linear-gradient(90deg, #f43f5e, #6366f1); }
      .g2 { background: linear-gradient(to bottom right, #fde68a, #f97316 60%, #7c2d12); border-radius: 12px; }
      .g3 { background-image: linear-gradient(180deg, rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.6)); background-color: #0ea5e9; }
      .g4 { background: linear-gradient(135deg, #22c55e 20px, #0f172a 80px); border: 3px solid #0f172a; border-radius: 8px; }
      .g5 { background: linear-gradient(to right, #fff, #a78bfa); color: #1e1b4b; padding: 8px; font-weight: 700; }
      .g6 { background: linear-gradient(45deg, red, orange, yellow, green, blue); border-radius: 30px; }
    </style>
    <main class="fx">
      <div class="bar">
        @for (const i of [0, 1, 2, 3, 4, 5]; key i) {
          <button class="b" onClick={() => setOn(on.map((v, k) => (k === i ? !v : v)))}>{'on ' + i}</button>
        }
        <button class="b" onClick={() => setBlockSpan(!blockSpan)}>span</button>
        <button class="b" onClick={() => setHidden(!hidden)}>hide</button>
        <button class="b" onClick={() => setExtra(!extra)}>extra</button>
        <button class="b" onClick={() => setOrder([order[N - 1], ...order.slice(0, N - 1)])}>rotate</button>
        <button class="b" onClick={() => setOrder([...order].reverse())}>reverse</button>
        <button class="b" onClick={() => setText(text === 'short' ? 'a much longer piece of text that wraps onto more lines inside the narrow box' : 'short')}>text</button>
        <button class="b" onClick={() => setWide(!wide)}>wide</button>
        <button class="b" onClick={() => setFlip(!flip)}>grad</button>
      </div>
      <div class="items">
        @if (extra) {
          <div class="item">extra first</div>
        }
        @for (const i of order; key i) {
          <div class={on[i] ? 'item on' : 'item'}>{'item ' + i}</div>
        }
      </div>
      <p class="para">Before <span class={blockSpan ? 'span-block' : ''}>middle</span> after</p>
      <div class="grads">
        <div class={flip ? 'g g2' : 'g g1'}></div>
        <div class={flip ? 'g g1' : 'g g2'}></div>
        <div class="g g3"></div>
        <div class="g g4"></div>
        <div class="g g5">Gradient text box</div>
        <div class="g g6"></div>
      </div>
      <div class="row">
        <div class={hidden ? 'gone' : 'tag'}>maybe hidden</div>
        <div class={wide ? 'tag wide' : 'tag narrow'}>{text as string}</div>
      </div>
    </main>
  </>
}
