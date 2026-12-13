import { useState } from 'octane';

// alert(), confirm() and prompt() (tests/e2e/native-dialogs): the browser's blocking dialogs on
// web, the platform's system dialog on native, where they return a Promise. `await` gives the same
// result on both: the button pressed (or text entered / null for prompt), after the dialog closed.
// Calls made while a dialog is shown wait their turn.
const log: string[] = [];

export function App() @{
  const [text, setText] = useState('log:');
  const note = (entry: string) => {
    log.push(entry);
    setText(`log: ${log.join(' ')}`);
  };
  const ask = async () => note((await confirm('Delete this item?')) ? 'ok' : 'cancel');
  const tell = async () => {
    await alert('Saved');
    note('closed');
  };
  const askName = async () => {
    const v = await prompt('Your name?', 'Ada');
    note('prompt:' + (v === null ? 'null' : v));
  };
  const queue = () => {
    // Not awaited: the second call waits for the first dialog to close.
    Promise.resolve(alert('First')).then(() => note('first'));
    Promise.resolve(alert('Second')).then(() => note('second'));
  };

  <>
    <style>
      body { margin: 0 }
      .page { display: flex; flex-direction: column; gap: 12px; padding: 80px 16px 16px; font-family: var(--font-sans, system-ui); font-size: 15px }
      button { padding: 12px; font-size: 16px }
    </style>
    <main class="page">
      <button onClick={ask}>Ask</button>
      <button onClick={tell}>Tell</button>
      <button onClick={askName}>Prompt</button>
      <button onClick={queue}>Queue</button>
      <p>{text}</p>
    </main>
  </>
}
