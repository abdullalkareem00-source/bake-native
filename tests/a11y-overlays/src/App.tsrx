import { useLayoutEffect, useRef, useState } from 'octane';

// Overlay semantics, one screen (tests/e2e/a11y-overlays): every role and state here must read
// the same in Chromium's accessibility tree and on each native host.
// - A modal dialog (role="dialog" + aria-modal="true") with no focus code of its own on native:
//   the core moves the focus to its first button when it opens and back to the trigger when it
//   closes. On the web, where the browser does not do that for an ARIA modal, the same moves are
//   made here (web only), as a focus scope would. "focus: …" shows where the focus is; the
//   dialog repeats it ("dialog focus: …"): with aria-modal, assistive technology (and XCUITest,
//   which agent-device captures through on the unfolded iPhone Duo) sees only the dialog.
// - Native radios (one group by name) and an ARIA radiogroup.
// - A menu button with aria-haspopup / aria-controls and its menu, a listbox with an
//   aria-activedescendant, a table and a tooltip.
// - A calendar grid as the shadcn example's: a row of weekday column headers, then rows of
//   gridcells, each holding a day's button (the first cell empty); the picked day's cell is
//   aria-selected and "picked: …" shows it.
const WEB = import.meta.env.BAKE_TARGET === 'web';

export function App() @{
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState('none');
  const [size, setSize] = useState('Medium');
  const [plan, setPlan] = useState('Free');
  const [menu, setMenu] = useState(false);
  const [active, setActive] = useState(0);
  const [day, setDay] = useState(0);
  const content = useRef(null);
  const trigger = useRef(null);
  useLayoutEffect(() => {
    if (!WEB || !open) return undefined;
    const back = document.activeElement;
    content.current?.querySelector('button')?.focus();
    return () => back?.focus?.();
  }, [open]);
  const fruits = ['Apple', 'Pear', 'Plum'];

  <>
    <style>
      .page { display: flex; flex-direction: column; gap: 12px; padding: 16px; font-family: var(--font-sans, system-ui); }
      .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
      .b { padding: 6px 12px; border: 1px solid #888; border-radius: 6px; background: #f2f2f2; }
      .scrim { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(0, 0, 0, 0.4); }
      .dialog { display: flex; flex-direction: column; gap: 12px; padding: 16px; border-radius: 12px; background: white; width: 260px; }
      .menu { display: flex; flex-direction: column; border: 1px solid #888; border-radius: 6px; padding: 4px; width: 160px; }
      .item { padding: 6px 8px; }
      .opt { padding: 4px 8px; }
      .opt-on { background: #dbeafe; }
      .table { display: flex; flex-direction: column; }
      .tr { display: grid; grid-template-columns: 1fr 1fr; }
      .cal { display: flex; flex-direction: column; gap: 4px; }
      .tr7 { display: grid; grid-template-columns: 48px 48px 48px; }
      .tip { padding: 4px 8px; border-radius: 4px; background: #111; color: white; font-size: 12px; }
      .radio { display: flex; gap: 6px; align-items: center; }
      .aria-radio { padding: 4px 8px; border: 1px solid #888; border-radius: 999px; }
      .aria-radio-on { background: #2563eb; color: white; }
    </style>
    <main class="page">
      <div data-testid="focus-line">{'focus: ' + focus}</div>
      <div class="row">
        <button class="b" ref={trigger} aria-haspopup="dialog" onFocus={() => setFocus('Open dialog')} onClick={() => setOpen(true)}>Open dialog</button>
        <button class="b" aria-haspopup="menu" aria-expanded={menu ? 'true' : 'false'} aria-controls="actions" onFocus={() => setFocus('Actions')} onClick={() => setMenu(!menu)}>Actions</button>
      </div>
      @if (menu) {
        <div class="menu" role="menu" id="actions" aria-label="Actions">
          <div class="item" role="menuitem" tabindex="-1" onClick={() => setMenu(false)}>Copy</div>
          <div class="item" role="menuitem" tabindex="-1" onClick={() => setMenu(false)}>Paste</div>
          <div class="item" role="menuitem" tabindex="-1" aria-disabled="true">Delete</div>
        </div>
      }
      <div class="row" role="group" aria-label="Size">
        @for (const s of ['Small', 'Medium', 'Large']; key s) {
          <label class="radio">
            <input type="radio" name="size" value={s} checked={size === s} onChange={() => setSize(s)} />
            {s}
          </label>
        }
      </div>
      <div class="row" role="radiogroup" aria-label="Plan">
        @for (const p of ['Free', 'Pro']; key p) {
          <div class={plan === p ? 'aria-radio aria-radio-on' : 'aria-radio'} role="radio" tabindex="0" aria-checked={plan === p ? 'true' : 'false'} onClick={() => setPlan(p)}>{p}</div>
        }
      </div>
      <div
        role="listbox"
        aria-label="Fruit"
        tabindex="0"
        aria-activedescendant={'fruit-' + active}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') setActive(Math.min(active + 1, 2)); if (e.key === 'ArrowUp') setActive(Math.max(active - 1, 0)); }}
      >
        @for (const [i, f] of fruits.entries(); key f) {
          <div class={i === active ? 'opt opt-on' : 'opt'} role="option" id={'fruit-' + i} aria-selected={i === active ? 'true' : 'false'} onClick={() => setActive(i)}>{f}</div>
        }
      </div>
      <div class="table" role="table" aria-label="People">
        <div class="tr" role="row"><div role="columnheader">Name</div><div role="columnheader">Role</div></div>
        <div class="tr" role="row"><div role="cell">Kai</div><div role="cell">Owner</div></div>
      </div>
      <div data-testid="picked-line">{'picked: ' + (day ? 'November ' + day : 'none')}</div>
      <div class="cal" role="grid" aria-label="November 2026">
        <div class="tr7" role="row">
          <div role="columnheader" aria-label="Sunday">Su</div>
          <div role="columnheader" aria-label="Monday">Mo</div>
          <div role="columnheader" aria-label="Tuesday">Tu</div>
        </div>
        <div class="tr7" role="row">
          <div role="gridcell"></div>
          <div role="gridcell" aria-selected={day === 1 ? 'true' : 'false'}><button class="b" aria-label="November 1" onClick={() => setDay(1)}>1</button></div>
          <div role="gridcell" aria-selected={day === 2 ? 'true' : 'false'}><button class="b" aria-label="November 2" onClick={() => setDay(2)}>2</button></div>
        </div>
      </div>
      <div class="row">
        <div class="tip" role="tooltip">Saves the file</div>
      </div>
    </main>
    @if (open) {
      <div class="scrim">
        <div class="dialog" role="dialog" aria-modal="true" aria-label="Invite" ref={content}>
          <div>Invite a teammate</div>
          <div data-testid="dialog-focus-line">{'dialog focus: ' + focus}</div>
          <button class="b" onFocus={() => setFocus('Cancel')} onClick={() => setOpen(false)}>Cancel</button>
          <button class="b" onFocus={() => setFocus('Send')} onClick={() => setOpen(false)}>Send</button>
        </div>
      </div>
    }
  </>
}
