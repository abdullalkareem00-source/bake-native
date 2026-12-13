// expect: (none)
// A signals module whose component body holds a `use()` value and a `useMemo` with omitted
// dependencies: the compiler memoizes both creations, and the memo must come from the universal
// core, not from the DOM runtime (`octane/internal/client` would bring `document` into a native
// bundle).
import { use, useMemo } from 'octane';
import { signal$ } from 'octane/signals';

const count$ = signal$(0);
const greetings = { en: Promise.resolve('Hello') };

function Greeting(props) @{
  const text = use(props.load());
  // bake-allow aot-signals -- a signal read inside a memo is what this fixture checks: it must build on native
  const total = useMemo(() => (props.items as string[]).length + count$.get());
  <p>{text as string}{total}</p>
}

export function App() @{
  <main>
    <Greeting load={() => greetings.en} items={['a', 'b']} />
    <p>{count$}</p>
    <button onClick={() => count$.set((value) => value + 1)}>Add</button>
  </main>
}
