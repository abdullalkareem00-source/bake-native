// expect: (none)
// A module that imports octane/signals and renders child components: the compiler's warm plan
// (child prefetch) must not bring the DOM runtime into a native bundle.
import { signal$ } from 'octane/signals';

const count$ = signal$(0);

function Label(props) @{
  <p class="label">{props.title as string}</p>
}

function Count() @{
  <p>{count$}</p>
}

export function App() @{
  <main>
    <Label title="Count" />
    <Count />
    <button onClick={() => count$.set((value) => value + 1)}>Add</button>
  </main>
}
