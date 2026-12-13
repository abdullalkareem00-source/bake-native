// expect: global-confirm-sync
// A native confirm() returns a Promise: `if (confirm(x))` would always be true.

export function App() @{
  const remove = () => {
    if (confirm('Delete this item?')) console.log('deleted');
  };
  <button onClick={remove}>Delete</button>
}
