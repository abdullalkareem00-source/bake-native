import { useState } from 'octane';

// The Octane version of ../app/src/App.tsx: each handler checks that `currentTarget` is the
// element whose handler runs (the target, or the ancestor a focus or key event reached) and that
// it is null once dispatch is over. event-current-target.test.ts drives the native bundle.
const NAMES = ['input', 'change', 'select', 'scroll', 'submit', 'focus-parent', 'key-parent'];
const ROWS = Array.from({ length: 12 }, (_, i) => i + 1);

function judge(e, field, parent) {
  const current = e.currentTarget;
  if (current == null) return 'no currentTarget';
  if (parent ? current === e.target : current !== e.target) return parent ? 'currentTarget is the target' : 'currentTarget is not the target';
  const type = field === 'checked' ? 'boolean' : field === 'scrollTop' ? 'number' : 'string';
  if (field && typeof current[field] !== type) return 'currentTarget.' + field + ' is ' + typeof current[field];
  return 'ok';
}

export function App() @{
  const [checks, setChecks] = useState(() => Object.fromEntries(NAMES.map((n) => [n, '-'])));
  const record = (name, e, field, parent) => {
    const during = judge(e, field, parent);
    queueMicrotask(() => {
      const result = during !== 'ok' ? during : e.currentTarget === null ? 'ok' : 'currentTarget stays after dispatch';
      setChecks((c) => (c[name] === '-' || c[name] === 'ok' ? { ...c, [name]: result } : c));
    });
  };

  <main class="page">
    <div data-testid="form" class="form" onFocus={(e) => record('focus-parent', e, null, true)} onKeyDown={(e) => record('key-parent', e, null, true)}>
      <input class="field" data-testid="field" aria-label="Field" onInput={(e) => record('input', e, 'value', false)} />
      <input class="field" data-testid="commit" aria-label="Commit" onSubmit={(e) => record('submit', e, 'value', false)} />
      <input type="checkbox" data-testid="check" aria-label="Check" onChange={(e) => record('change', e, 'checked', false)} />
      <select data-testid="select" aria-label="Pick" onChange={(e) => record('select', e, 'value', false)}>
        <option value="a">Apple</option>
        <option value="b">Banana</option>
      </select>
    </div>
    <section class="list" data-testid="list" onScroll={(e) => record('scroll', e, 'scrollTop', false)}>
      @for (const r of ROWS; key r) {
        <div class="row">{'Row ' + r}</div>
      }
    </section>
    <div class="checks">
      @for (const n of NAMES; key n) {
        <p class="check" data-testid={'check-' + n}>{n + ' ' + checks[n]}</p>
      }
    </div>
  </main>
}
