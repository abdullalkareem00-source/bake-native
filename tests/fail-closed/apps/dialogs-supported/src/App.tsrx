// expect: (none)
// bake: yes
// alert / confirm / prompt outside the first render: awaited, returned, through Promise.resolve, and a bare alert.
import { useState } from 'octane';

const ask = (text: string) => confirm(text);

export function App() @{
  const [answer, setAnswer] = useState('');
  const remove = async () => {
    if (await confirm('Delete this item?')) setAnswer('deleted');
    const name = await window.prompt('Rename?', 'item');
    if (name !== null) setAnswer(name);
    await window.alert('Done');
  };
  <main>
    <div>
      <button onClick={remove}>Delete</button>
      <button onClick={() => Promise.resolve(ask('Keep?')).then((ok) => setAnswer(String(ok)))}>Keep</button>
      <button onClick={() => alert('Hello')}>Hello</button>
    </div>
    <p>{answer}</p>
  </main>
}
