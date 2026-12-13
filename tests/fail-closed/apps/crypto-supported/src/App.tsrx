// expect: (none)
// bake: yes
// crypto.randomUUID / getRandomValues outside the first render, and a uuid library's feature test.
import { useState } from 'octane';

const newId = () => (typeof crypto !== 'undefined' && typeof crypto.subtle === 'undefined' ? crypto.randomUUID() : '');

export function App() @{
  const [id, setId] = useState('');
  const [bytes, setBytes] = useState('');
  <main>
    <div>
      <button onClick={() => setId(newId())}>New id</button>
      <button onClick={() => setBytes(crypto.getRandomValues(new Uint8Array(4)).join(' '))}>Bytes</button>
    </div>
    <p>{id + ' ' + bytes}</p>
  </main>
}
