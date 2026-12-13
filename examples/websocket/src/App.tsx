import { useEffect, useRef, useState } from 'react';
import './styles.css';

export function App() {
  const socket = useRef<WebSocket | null>(null);
  const [url, setUrl] = useState('');
  const [status, setStatus] = useState('Offline');
  const [text, setText] = useState('');
  const [bytes, setBytes] = useState('');
  useEffect(() => () => socket.current?.close(), []);

  function connect(protocol?: string) {
    setText('');
    setBytes('');
    setStatus('Connecting');
    try {
      const ws = new WebSocket(url || 'ws://127.0.0.1:8792', protocol);
      socket.current = ws;
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => setStatus('Connected · ' + (ws.protocol || 'no protocol'));
      ws.onmessage = ({ data }) => {
        if (typeof data === 'string') setText(data);
        else setBytes(Array.from(new Uint8Array(data)).join(' · '));
      };
      ws.onclose = ({ code }) => {
        socket.current = null;
        setStatus('Closed · ' + code);
      };
    } catch {
      setStatus('Invalid URL');
    }
  }

  function send() {
    socket.current?.send('안녕, BakeNative!');
    socket.current?.send(new Uint8Array([99, 0, 128, 255, 99]).subarray(1, 4));
  }

  const online = status.startsWith('Connected');
  return (
    <main>
      <div className="eyebrow">NETWORK LAB</div>
      <h1>WebSocket echo</h1>
      <div className="status">
        <div className={online ? 'light active' : 'light'} />
        {status}
      </div>
      <div className="label">Echo server</div>
      <input
        aria-label="Echo server"
        placeholder="ws://127.0.0.1:8792"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
      />
      <div className="actions">
        <button disabled={status === 'Connecting'} onClick={online ? send : () => connect('echo')}>
          {online ? 'Send both' : 'Connect'}
        </button>
        {!online && (
          <button className="close" disabled={status === 'Connecting'} onClick={() => connect()}>
            No protocol
          </button>
        )}
        {online && (
          <button className="close" onClick={() => socket.current?.close(1000, 'Done')}>
            Disconnect
          </button>
        )}
      </div>
      <div className="reply">
        <div className="label">Text received</div>
        <div className="value">{text || '—'}</div>
        <div className="label">Bytes received</div>
        <div className="value">{bytes || '—'}</div>
      </div>
    </main>
  );
}
