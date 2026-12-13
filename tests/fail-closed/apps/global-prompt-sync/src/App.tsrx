// expect: global-confirm-sync
// A native prompt() returns a Promise: `const v = prompt(x)` is a Promise.

export function App() @{
  const rename = () => {
    const name = prompt('Rename item?', 'item');
    console.log(name);
  };
  <button onClick={rename}>Rename</button>
}
