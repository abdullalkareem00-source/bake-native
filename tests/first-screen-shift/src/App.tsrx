import { useEffect, useState } from 'octane';

// The first screen is the first render with its defaults: the title's parameter default and one
// placeholder row. The real rows come from an effect right after the first commit: that update
// moves the footer down two rows, which the core measures (settle shift); the first commit
// itself moves nothing (first commit shift 0).
export function App({ title = 'Your orders' }) @{
  const [rows, setRows] = useState(['Loading…']);
  useEffect(() => setRows(['Coffee beans, 1 kg', 'Oat milk, 6 pack', 'Paper filters']), []);

  <>
    <style>
      .page { display: flex; flex-direction: column; gap: 8px; padding: 24px 16px; font-family: system-ui; }
      h1 { margin: 0; font-size: 28px; }
      .row { height: 44px; padding: 0 12px; border: 1px solid #ddd; border-radius: 10px; font-size: 17px; line-height: 44px; }
      .footer { margin: 0; color: #555; font-size: 15px; }
    </style>
    <main class="page" data-testid="page">
      <h1 data-testid="title">{title}</h1>
      @for (const r of rows; key r) {
        <div class="row" data-testid="row">{r}</div>
      }
      <p class="footer" data-testid="footer">{'Delivered weekly'}</p>
    </main>
  </>
}
