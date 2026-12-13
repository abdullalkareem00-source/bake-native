// Rule 6 (aot-signals), passing: handles bound in markup (text, class, a derived handle), reads
// in handlers and effects, and reads during render that decide structure (control flow, a list,
// a component prop, a value a handler reads), which only a render can follow.
// expect: (none)
import { useEffect } from 'octane';
import { derived$, signal$ } from 'octane/signals';

const count$ = signal$(1);
const tone$ = derived$(() => (count$.get() > 1 ? 'n many' : 'n'));
const step$ = signal$('idle');
const bag$ = signal$([{ key: 'a', name: 'Apple' }]);

function Badge(props: { n: number }) @{
  <span class="badge">{props.n}</span>
}

export function App() @{
  const step = step$.get();
  const bag = bag$.get();
  const busy = step === 'paying';
  useEffect(() => { if (count$.get() > 10) count$.set(0); });
  <main>
    <p class={tone$}>{count$}</p>
    <button onClick={() => count$.set((n) => n + 1)}>add</button>
    <button onClick={() => { if (!busy) step$.set('paying'); }}>pay</button>
    @if (step === 'done') {
      <p>done</p>
    }
    @for (const i of bag; key i.key) {
      <p>{i.name}</p>
    }
    <Badge n={bag$.get().length} />
  </main>
}
