import { useState } from 'octane';

export function App() @{
  const [on, setOn] = useState(false);
  <>
    <style>
      .page { display: flex; flex-direction: column; gap: 16px; padding: 16px; font-family: system-ui; }
      .row { display: flex; gap: 24px; align-items: center; }
      .box { width: 80px; height: 80px; border-radius: 12px; background: #6366f1; }
      .r1 { transform: rotate(15deg); }
      .r2 { transform: translate(20px, 10%) scale(0.8); background: #f43f5e; }
      .r3 { transform: scale(1.2, 0.6); background: linear-gradient(135deg, #22c55e, #0ea5e9); }
      .t { transition: opacity 400ms ease-out, transform 500ms cubic-bezier(0.2, 0.8, 0.2, 1), background-color 400ms ease; }
      .t.on { opacity: 0.35; transform: translateX(120px) rotate(45deg); background-color: #f59e0b; }
      @keyframes pulse { from { transform: scale(1); opacity: 0.6 } to { transform: scale(2.4); opacity: 0 } }
      @keyframes spin { to { transform: rotate(360deg) } }
      .dot { width: 24px; height: 24px; border-radius: 12px; background: #16a34a; }
      .ring { animation: pulse 1.2s ease-out infinite; }
      .spinner { width: 40px; height: 40px; border-radius: 8px; background: #0f172a; animation: spin 1s linear infinite; }
    </style>
    <main class="page">
      <button class="toggle" onClick={() => setOn(!on)}>toggle</button>
      <div class="row">
        <div class="box r1"></div>
        <div class="box r2"></div>
        <div class="box r3"></div>
      </div>
      <div class="row">
        <div class={on ? 'box t on' : 'box t'}></div>
      </div>
      <div class="row">
        <div class="dot ring"></div>
        <div class="spinner"></div>
      </div>
    </main>
  </>
}
