import { useState } from 'octane';

export function App() @{
  const [count, setCount] = useState(0);

  <div class="lp-live-counter">
    <div role="status">{'Count: ' + count}</div>
    <button onClick={() => setCount(count + 1)}>
      Increment
    </button>
  </div>
}
