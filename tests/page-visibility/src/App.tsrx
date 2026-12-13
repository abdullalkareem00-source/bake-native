import { useEffect, useRef, useState } from 'octane';

// document.visibilityState, document.hidden and visibilitychange (tests/e2e/page-visibility): the
// app going to the background is a hidden tab, coming back a visible one. The first render reads
// the state too: always "visible", on the web and in a baked first screen.
const first = document.visibilityState;
const log: string[] = [];

export function App() @{
  const [text, setText] = useState('changes: none');
  const [now, setNow] = useState(document.visibilityState);
  const [listening, setListening] = useState(true);
  const listenerRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    const changed = () => {
      log.push(`${document.visibilityState}/${document.hidden}`);
      setNow(document.visibilityState);
      setText(`changes: ${log.join(' ')}`);
    };
    listenerRef.current = changed;
    document.addEventListener('visibilitychange', changed);
    return () => {
      document.removeEventListener('visibilitychange', changed);
      if (listenerRef.current === changed) listenerRef.current = null;
    };
  }, []);
  const stopListening = () => {
    if (listenerRef.current) {
      document.removeEventListener('visibilitychange', listenerRef.current);
      listenerRef.current = null;
    }
    setListening(false);
  };

  <>
    <style>
      body { margin: 0 }
      .page { display: flex; flex-direction: column; gap: 12px; padding: 80px 16px 16px; font-family: var(--font-sans, system-ui); font-size: 15px }
      button { padding: 12px; font-size: 16px }
    </style>
    <main class="page">
      <p>{`first render: ${first}`}</p>
      <p>{`now: ${now}`}</p>
      <p>{text}</p>
      <p>{`listening: ${listening ? 'on' : 'off'}`}</p>
      <button onClick={stopListening}>Stop listening</button>
    </main>
  </>
}
