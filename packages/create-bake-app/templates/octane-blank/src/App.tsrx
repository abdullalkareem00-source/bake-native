import { useState } from 'octane';

const APP = '__TITLE__';

export function App() @{
  const [count, setCount] = useState(0);

  <div class="page">
    <div class="card">
      <div class="title">{APP}</div>
      <div class="sub">Edit src/App.tsrx and src/styles.css to get started.</div>
      <div class="count">{count}</div>
      <div class="actions">
        <button type="button" class="btn secondary" onClick={() => setCount(0)}>
          Reset
        </button>
        <button type="button" class="btn primary" onClick={() => setCount(count + 1)}>
          Increment
        </button>
      </div>
    </div>
  </div>
}
