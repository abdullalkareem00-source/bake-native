import { useState, useEffect } from 'octane';
import { exposeState } from '@bake-native/octane/devtools';

// The `bake inspect` example: one source for web and Windows. A ticker on a 1 s
// interval (the clock fixture drives it), a greeting fetched from an API the test mocks (the
// net fixture answers it), and the app state exposed to `bake inspect state`.
// tests/e2e/tests/inspect.e2e.ts runs the same test file on both.
const API = 'https://api.example.com/greeting';

let ticksNow = 0;
let greetingNow = '';
exposeState('ticks', () => ticksNow);
exposeState('greeting', () => greetingNow);

export function App() @{
  const [ticks, setTicks] = useState(0);
  const [greeting, setGreeting] = useState('');
  const [status, setStatus] = useState('Idle');

  useEffect(() => {
    const id = setInterval(() => {
      ticksNow += 1;
      setTicks(ticksNow);
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const load = async () => {
    setStatus('Loading');
    try {
      const res = await fetch(API, { headers: { accept: 'application/json' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const body = await res.json();
      greetingNow = body.message;
      setGreeting(body.message);
      setStatus('Loaded');
    } catch (e) {
      setStatus('Failed: ' + e.message);
    }
  };

  <main class="page">
    <h1>Inspect</h1>
    <p class="ticks" data-testid="ticks">{'Ticks: ' + ticks}</p>
    <button data-testid="load" onClick={load}>Load greeting</button>
    <p class="status" data-testid="status">{status}</p>
    @if (greeting) {
      <p class="greeting" data-testid="greeting">{greeting}</p>
    }
  </main>
}
