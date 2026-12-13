// Rule 6 (aot-signals): signal reads during render where a handle binding would do, a signal
// created during render, a handle passed as an event handler.
// expect: aot-signals 11 12 14 15 15 18 20
import { derived$, signal$ } from 'octane/signals';

const count$ = signal$(1);
const name$ = signal$('Ada');
const ROWS = [{ id: 1, value$: signal$(0, { key: 'row:1' }) }];

export function App() @{
  const label = 'Hi ' + name$.get();
  const local$ = signal$(0);
  <main>
    <p>{count$.get()}</p>
    <p class={count$.get() > 1 ? 'n many' : 'n'}>{count$.get() > 1 ? 'many' : 'one'}</p>
    <p>{label}</p>
    <p>{local$}</p>
    <button onClick={count$}>add</button>
    @for (const r of ROWS; key r.id) {
      <p>{String(r.value$.get())}</p>
    }
  </main>
}
