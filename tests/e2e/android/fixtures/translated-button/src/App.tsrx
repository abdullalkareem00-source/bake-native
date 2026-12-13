import { useState } from 'octane';

export function App() @{
  const [count, setCount] = useState(0);
  <main>
    <style>
      main { display: flex; flex-direction: column; align-items: flex-start; }
      .box { box-sizing: border-box; width: 80px; height: 48px; }
      .moved { width: 80px; height: 48px; transform: translate(150%, -100%); }
    </style>
    <button class="box">Origin</button>
    <div class="moved">
      <button class="box" onClick={() => setCount((n) => n + 1)}>{'Count ' + count}</button>
    </div>
  </main>
}
