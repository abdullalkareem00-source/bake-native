import { useState } from 'octane';
import { signal$ } from 'octane/signals';

// examples/bench with signals. Same screen and clickables, in pre-order, as ../src/App.tsrx:
//   0 "tick"   the counter text changes (a signal bound to one text node)
//   1 "all"    every row's value changes (1000 bound text nodes, one batch)
//   2 "rotate" moves the last row to the front (keyed move: state, the component renders)
//   3..        row k toggles its own selected state (one bound class deep in the list)
const ROWS = 1000;
const ticks$ = signal$(0);
// One signal per row and field: an explicit key gives each its own cell.
const initial = Array.from({ length: ROWS }, (_, i) => ({
  id: i,
  label: 'Row ' + i,
  value$: signal$(i, { key: 'bench:value:' + i }),
  class$: signal$('row', { key: 'bench:class:' + i }),
}));

export function App() @{
  const [rows, setRows, getRows] = useState(initial);

  <>
    <style>
      .bench { display: flex; flex-direction: column; gap: 8px; padding: 12px; font-family: system-ui; }
      .bar { display: flex; gap: 8px; align-items: center; }
      .act { padding: 4px 10px; border-radius: 6px; background: #e8e8ee; border: 1px solid #c8c8d0; }
      .list { display: flex; flex-direction: column; border: 1px solid #ddd; border-radius: 8px; }
      .row { display: flex; justify-content: space-between; padding: 6px 10px; border-bottom: 1px solid #eee; }
      .row-on { background: #dfe9ff; }
      .label { font-weight: 500; }
      .value { color: #666; }
    </style>
    <main class="bench">
      <div class="bar">
        <button class="act" onClick={() => ticks$.set((n) => n + 1)}>tick</button>
        <button class="act" onClick={() => { for (const r of getRows()) r.value$.set((v) => v + 1); }}>all</button>
        <button class="act" onClick={() => { const r = getRows(); setRows([r[r.length - 1], ...r.slice(0, -1)]); }}>rotate</button>
        <p>ticks {ticks$}</p>
      </div>
      <div class="list">
        @for (const r of rows; key r.id) {
          <div class={r.class$} onClick={() => r.class$.set((c) => (c === 'row' ? 'row row-on' : 'row'))}>
            <span class="label">{r.label as string}</span>
            <span class="value">{r.value$}</span>
          </div>
        }
      </div>
    </main>
  </>
}
