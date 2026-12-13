// expect: (none)
// A component that reads a signal during render (`.get()`) and renders child components: the
// compiler's warm plan (child prefetch) and its memos must come from the universal core, not from
// the DOM runtime (`octane/internal/client` would bring `document` into a native bundle).
import { signal$ } from 'octane/signals';

const count$ = signal$(0);

function Label(props) @{
  <p class="label">{props.title as string}</p>
}

function Badge(props) @{
  <p class="badge">{props.value as number}</p>
}

export function App() @{
  const count = count$.get();
  <main>
    <Label title="Count" />
    <Label title={count > 1 ? 'Many' : 'One'} />
    <Badge value={count * 2} />
    <button onClick={() => count$.set((value) => value + 1)}>Add</button>
  </main>
}
