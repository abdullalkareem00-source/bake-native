// parity5 / a11y parity: one screen with the widgets and ARIA the core's semantic tree
// supports, so the web-vs-core role / name check (a11y.ts) and the UI Automation test
// (tests/e2e/a11y/windows.e2e.ts) cover them: labelled fields, a checkbox in its label, search, select, range, an ARIA
// range with its own bounds and value text, tabs,
// a toggle button with a description, a disclosure button, a polite live region in a box with a
// test id (an element group of its own on every host), a list.
// Built only into the app-a11y variant (tests/e2e/parity5/variants.ts), which shows it first.
import { useState } from 'octane';

export function A11y() @{
  const [count, setCount] = useState(0);
  const [tab, setTab] = useState('one');
  const [open, setOpen] = useState(false);
  const [bold, setBold] = useState(false);
  <main class="demo a11y-demo">
    <h2 class="demo-title">Accessibility</h2>
    <section class="a11y-group" aria-labelledby="a11y-form-title">
      <h3 id="a11y-form-title" class="a11y-sub">Form</h3>
      <span id="a11y-email-label">Email</span>
      <input class="a11y-field" aria-labelledby="a11y-email-label" data-testid="email" placeholder="you@example.com" />
      <label class="a11y-row"><input type="checkbox" data-testid="remember" />{' Remember me'}</label>
      <input class="a11y-field" type="search" placeholder="Search tasks" data-testid="search" />
      <select aria-label="Size" data-testid="size">
        <option value="s">Small</option>
        <option value="m">Medium</option>
      </select>
      <input type="range" aria-label="Volume" min="0" max="10" value="3" data-testid="volume" />
      <div class="a11y-meter" role="progressbar" aria-label="Upload" aria-valuemin="0" aria-valuemax="200" aria-valuenow="50" aria-valuetext="25 percent" data-testid="upload">
        <div class="a11y-meter-fill" />
      </div>
    </section>
    <div class="a11y-tabs" role="tablist" aria-label="Views">
      <div class="a11y-tab" role="tab" tabindex="0" aria-selected={tab === 'one' ? 'true' : 'false'} data-testid="tab-one" onClick={() => setTab('one')}>One</div>
      <div class="a11y-tab" role="tab" tabindex="-1" aria-selected={tab === 'two' ? 'true' : 'false'} data-testid="tab-two" onClick={() => setTab('two')}>Two</div>
    </div>
    <button class="a11y-button" aria-pressed={bold ? 'true' : 'false'} aria-describedby="a11y-hint" data-testid="bold" onClick={() => setBold(!bold)}>Bold</button>
    <span id="a11y-hint" class="a11y-hint">Toggles bold text</span>
    <button class="a11y-button" aria-expanded={open ? 'true' : 'false'} data-testid="more" onClick={() => setOpen(!open)}>More options</button>
    @if (open) {
      <p data-testid="more-panel">Extra options</p>
    }
    <div class="a11y-actions" data-testid="actions">
      <button class="a11y-button" data-testid="add" onClick={() => setCount(count + 1)}>Add item</button>
      <p class="a11y-status" aria-live="polite" data-testid="status">{count + ' items'}</p>
    </div>
    <ul class="a11y-list" aria-label="Items">
      <li>First</li>
      <li>Second</li>
    </ul>
    <style>
      .a11y-demo { gap: 10px; }
      .a11y-group { display: flex; flex-direction: column; gap: 6px; }
      .a11y-sub { margin: 0; font-size: 16px; }
      .a11y-field { width: 240px; }
      .a11y-meter { width: 240px; height: 8px; border-radius: 4px; background: #d1d1d6; }
      .a11y-meter-fill { width: 25%; height: 8px; border-radius: 4px; background: #34c759; }
      .a11y-row { display: flex; align-items: center; gap: 4px; }
      .a11y-tabs { display: flex; gap: 8px; }
      .a11y-tab { padding: 4px 10px; border: 1px solid #8a8a8e; border-radius: 6px; }
      .a11y-button { align-self: flex-start; }
      .a11y-hint { font-size: 12px; }
      .a11y-actions { display: flex; flex-direction: column; gap: 6px; }
      .a11y-status { margin: 0; }
      .a11y-list { margin: 0; padding-left: 0; list-style: none; }
    </style>
  </main>
}
