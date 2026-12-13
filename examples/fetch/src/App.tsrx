import { useState } from 'octane';

// One source for web and native: fetch a JSON list from the local test server
// (server.ts), render it, and show abort / timeout / network errors the way the web reports
// them. The server answers http://127.0.0.1:8787 on both (CORS allows the web build); the
// Android emulator reaches the machine's loopback as 10.0.2.2 (cleartext allowed there by
// examples/android's debug network security config).
const API = import.meta.env.BAKE_TARGET === 'android' ? 'http://10.0.2.2:8787' : 'http://127.0.0.1:8787';

export function App() @{
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState('Idle');
  const [controller, setController, getController] = useState(null);

  const run = async (path, timeoutMs) => {
    getController()?.abort();
    const c = new AbortController();
    setController(c);
    setStatus('Loading…');
    const signal = timeoutMs ? AbortSignal.any([c.signal, AbortSignal.timeout(timeoutMs)]) : c.signal;
    try {
      const url = new URL(path, API);
      url.searchParams.set('count', '5');
      const res = await fetch(url, { signal, headers: { accept: 'application/json' } });
      if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + res.statusText);
      const body = await res.json();
      setItems(body.items);
      setStatus('Loaded ' + body.items.length + ' items');
    } catch (e) {
      setItems([]);
      setStatus(e.name + ': ' + e.message);
    }
  };

  <main class="page">
    <h1>Fetch</h1>
    <div class="actions">
      <button onClick={() => run('/items.json')}>Load</button>
      <button onClick={() => run('/slow', 300)}>Timeout</button>
      <button onClick={() => run('/missing')}>404</button>
      <button onClick={() => getController()?.abort()}>Cancel</button>
    </div>
    <p class="status">{status}</p>
    <ul class="list">
      @for (const item of items; key item.id) {
        <li class="row">
          <span class="name">{item.name}</span>
          <span class="price">{item.price.toFixed(2)}</span>
        </li>
      }
    </ul>
  </main>
}
