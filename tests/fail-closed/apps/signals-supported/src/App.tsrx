// expect: (none)
// Signals on native targets. Handles bind host props, text and top-level `style` values; reads
// during render re-render the component. useSignal$, createScope and createFamily build too.
import { createFamily, createScope, derived$, signal$ } from 'octane/signals';
import { useSignal$ } from 'octane/signals/client';

const count$ = signal$(1);
const tone$ = derived$(() => (count$.get() > 1 ? 'v many' : 'v'));
const color$ = derived$(() => (count$.get() > 1 ? 'red' : 'black'));
const scope = createScope({ scopeKey: 'fixture' });
const scoped$ = scope.signal$('scoped', 0);
const rows = createFamily(scope, (id: number) => scope.signal$(null, id));

export function App() @{
  const local$ = useSignal$(0);
  const row$ = rows.get(2);
  <main class="m">
    <p class={tone$}>{count$}</p>
    {/* bake-allow aot-signals -- a read during render must still build on native: this fixture checks it */}
    <p>{count$.get() > 1 ? 'many' : 'one'}</p>
    <p style={{ color: color$ }}>{local$}</p>
    <p>{scoped$}</p>
    <p>{row$}</p>
    <button onClick={() => { count$.set((value) => value + 1); local$.set((value) => value + 1); scoped$.set(1); }}>Add</button>
  </main>
}
