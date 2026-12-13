// Rule 2 (aot-for-key): missing, index, constant, item-independent and impure keys.
// expect: aot-for-key 10 13 16 19 22
const ROWS = [{ id: 1, name: 'a' }, { id: 2, name: 'b' }];
const PREFIX = 'row';

export function App() @{
  const salt = 'k';

  <ul>
    @for (const r of ROWS) {
      <li>{r.name}</li>
    }
    @for (const r of ROWS; index i; key i) {
      <li>{r.name}</li>
    }
    @for (const r of ROWS; key 'row') {
      <li>{r.name}</li>
    }
    @for (const r of ROWS; key PREFIX + salt) {
      <li>{r.name}</li>
    }
    @for (const r of ROWS; key r.id + Math.random()) {
      <li>{r.name}</li>
    }
  </ul>
}
