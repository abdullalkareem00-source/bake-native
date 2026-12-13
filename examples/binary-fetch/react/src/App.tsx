import { useState } from 'react';
import { transfer } from '../../src/transfer';
import '../../src/styles.css';

export function App() {
  const [address, setAddress] = useState('');
  const [result, setResult] = useState('Ready');
  const send = async () => {
    setResult('Sending…');
    try {
      setResult(await transfer(address));
    } catch (error) {
      setResult(String(error));
    }
  };
  return (
    <div className="transfer">
      <div className="title">Binary upload</div>
      <div className="details">
        Upload sample.bin and note.txt, then compare a view, an ArrayBuffer and a Blob byte for byte.
      </div>
      <input
        className="address"
        aria-label="Server URL"
        placeholder="Local server on port 8792"
        value={address}
        onChange={(e) => setAddress(e.target.value)}
      />
      <button className="send" disabled={result === 'Sending…'} onClick={send}>
        Upload and compare
      </button>
      <div className="result">{result}</div>
    </div>
  );
}
