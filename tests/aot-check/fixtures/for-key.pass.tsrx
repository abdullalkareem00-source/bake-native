// Rule 2: keys from item identity (header key, row-root key attribute, primitive items).
// expect: (none)
const ROWS = [{ id: 1, name: 'a' }, { id: 2, name: 'b' }];
const SIZES = ['s', 'm', 'l'];

export function App() @{
  <ul>
    @for (const r of ROWS; index i; key r.id) {
      <li>{i + 1 + '. ' + r.name}</li>
    }
    @for (const r of ROWS) {
      <li key={'row-' + r.id}>{r.name}</li>
    }
    @for (const s of SIZES; key s) {
      <li>{s}</li>
    }
    @for (const { id, name } of ROWS; key id) {
      <li>{name}</li>
    }
  </ul>
}
