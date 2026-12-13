import { useState } from 'octane';

// A press outside an open auto popover reaches the element under it and also closes the popover
// (tests/e2e/popover-backdrop), as in Chromium: the popover's `::backdrop` lets presses through
// (`pointer-events: none` in the UA style). The page styles `::backdrop` as Tailwind's preflight
// does, so the menu has one.
export function App() @{
  const [count, setCount] = useState(0);

  <>
    <style>
      *, ::before, ::after, ::backdrop { box-sizing: border-box; margin: 0; padding: 0 }
      body { margin: 0; background: white }
      .page { display: flex; flex-direction: column; align-items: flex-start; gap: 16px; padding: 80px 16px 16px; font-family: var(--font-sans, system-ui); }
      .b { padding: 8px 14px; border: 1px solid #888; border-radius: 6px; background: #f2f2f2; }
      .menu { margin: 0; padding: 4px; border: 1px solid #888; border-radius: 6px; background: white; width: 180px; }
      .item { padding: 8px; }
      .transformed-card { width: 160px; height: 88px; transform: translateX(16px); }
      .viewport-dialog { position: fixed; inset: 0; margin: auto; width: 55%; height: 120px; padding: 16px; background: white; }
      .viewport-dialog::backdrop { background: rgba(0, 0, 0, 0.5); }
    </style>
    <main class="page">
      <button class="b" popovertarget="actions" style={{ anchorName: '--actions' }}>Actions</button>
      <div
        class="menu"
        id="actions"
        popover="auto"
        role="menu"
        aria-label="Actions"
        style={{ position: 'fixed', inset: 'auto', positionAnchor: '--actions', top: 'calc(anchor(bottom) + 4px)', left: 'anchor(left)' }}
      >
        <div class="item" role="menuitem">Copy</div>
      </div>
      <div style={{ height: '160px' }} />
      <button class="b" onClick={() => setCount(count + 1)}>Count</button>
      <p>{'Pressed ' + count + (count === 1 ? ' time' : ' times')}</p>
      <div class="transformed-card">
        <button class="b" popovertarget="viewport-dialog">Open viewport dialog</button>
        <div class="viewport-dialog" id="viewport-dialog" popover="manual" role="dialog" aria-label="Viewport dialog">
          Viewport dialog is open
        </div>
      </div>
    </main>
  </>
}
