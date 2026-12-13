import { useEffect, useRef, useState } from 'react';
import './styles.css';

// The React version of tests/a11y-overlays (src/App.tsrx): overlay semantics on one screen, every
// role and state here reads the same in Chromium's accessibility tree and on each native host.
// - A modal dialog (role="dialog" + aria-modal="true") with no focus code of its own on native:
//   the core moves the focus to its first button when it opens and back to the trigger when it
//   closes. On the web the same moves are made here (web only), as a focus scope would.
// - Native radios (one group by name) and an ARIA radiogroup.
// - A menu button with aria-haspopup / aria-controls and its menu, a listbox with an
//   aria-activedescendant, a table and a tooltip.
// - A calendar grid: a row of weekday column headers, then rows of gridcells, each holding a
//   day's button (the first cell empty); the picked day's cell is aria-selected.
const WEB = import.meta.env.BAKE_TARGET === 'web';
const SIZES = ['Small', 'Medium', 'Large'];
const PLANS = ['Free', 'Pro'];
const FRUITS = ['Apple', 'Pear', 'Plum'];

export default function App() {
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState('none');
  const [size, setSize] = useState('Medium');
  const [plan, setPlan] = useState('Free');
  const [menu, setMenu] = useState(false);
  const [active, setActive] = useState(0);
  const [day, setDay] = useState(0);
  const content = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!WEB || !open) return undefined;
    const back = document.activeElement as HTMLElement | null;
    content.current?.querySelector('button')?.focus();
    return () => back?.focus?.();
  }, [open]);

  return (
    <>
      <main className="page">
        <div data-testid="focus-line">{'focus: ' + focus}</div>
        <div className="row">
          <button
            className="b"
            ref={trigger}
            aria-haspopup="dialog"
            onFocus={() => setFocus('Open dialog')}
            onClick={() => setOpen(true)}
          >
            Open dialog
          </button>
          <button
            className="b"
            aria-haspopup="menu"
            aria-expanded={menu ? 'true' : 'false'}
            aria-controls="actions"
            onFocus={() => setFocus('Actions')}
            onClick={() => setMenu(!menu)}
          >
            Actions
          </button>
        </div>
        {menu && (
          <div className="menu" role="menu" id="actions" aria-label="Actions">
            <div className="item" role="menuitem" tabIndex={-1} onClick={() => setMenu(false)}>
              Copy
            </div>
            <div className="item" role="menuitem" tabIndex={-1} onClick={() => setMenu(false)}>
              Paste
            </div>
            <div className="item" role="menuitem" tabIndex={-1} aria-disabled="true">
              Delete
            </div>
          </div>
        )}
        <div className="row" role="group" aria-label="Size">
          {SIZES.map((s) => (
            <label className="radio" key={s}>
              <input type="radio" name="size" value={s} checked={size === s} onChange={() => setSize(s)} />
              {s}
            </label>
          ))}
        </div>
        <div className="row" role="radiogroup" aria-label="Plan">
          {PLANS.map((p) => (
            <div
              className={plan === p ? 'aria-radio aria-radio-on' : 'aria-radio'}
              key={p}
              role="radio"
              tabIndex={0}
              aria-checked={plan === p ? 'true' : 'false'}
              onClick={() => setPlan(p)}
            >
              {p}
            </div>
          ))}
        </div>
        <div
          role="listbox"
          aria-label="Fruit"
          tabIndex={0}
          aria-activedescendant={'fruit-' + active}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setActive(Math.min(active + 1, 2));
            if (e.key === 'ArrowUp') setActive(Math.max(active - 1, 0));
          }}
        >
          {FRUITS.map((f, i) => (
            <div
              className={i === active ? 'opt opt-on' : 'opt'}
              key={f}
              role="option"
              id={'fruit-' + i}
              aria-selected={i === active ? 'true' : 'false'}
              onClick={() => setActive(i)}
            >
              {f}
            </div>
          ))}
        </div>
        <div className="table" role="table" aria-label="People">
          <div className="tr" role="row">
            <div role="columnheader">Name</div>
            <div role="columnheader">Role</div>
          </div>
          <div className="tr" role="row">
            <div role="cell">Kai</div>
            <div role="cell">Owner</div>
          </div>
        </div>
        <div data-testid="picked-line">{'picked: ' + (day ? 'November ' + day : 'none')}</div>
        <div className="cal" role="grid" aria-label="November 2026">
          <div className="tr7" role="row">
            <div role="columnheader" aria-label="Sunday">
              Su
            </div>
            <div role="columnheader" aria-label="Monday">
              Mo
            </div>
            <div role="columnheader" aria-label="Tuesday">
              Tu
            </div>
          </div>
          <div className="tr7" role="row">
            <div role="gridcell"></div>
            <div role="gridcell" aria-selected={day === 1 ? 'true' : 'false'}>
              <button className="b" aria-label="November 1" onClick={() => setDay(1)}>
                1
              </button>
            </div>
            <div role="gridcell" aria-selected={day === 2 ? 'true' : 'false'}>
              <button className="b" aria-label="November 2" onClick={() => setDay(2)}>
                2
              </button>
            </div>
          </div>
        </div>
        <div className="row">
          <div className="tip" role="tooltip">
            Saves the file
          </div>
        </div>
      </main>
      {open && (
        <div className="scrim">
          <div className="dialog" role="dialog" aria-modal="true" aria-label="Invite" ref={content}>
            <div>Invite a teammate</div>
            <div data-testid="dialog-focus-line">{'dialog focus: ' + focus}</div>
            <button className="b" onFocus={() => setFocus('Cancel')} onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button className="b" onFocus={() => setFocus('Send')} onClick={() => setOpen(false)}>
              Send
            </button>
          </div>
        </div>
      )}
    </>
  );
}
