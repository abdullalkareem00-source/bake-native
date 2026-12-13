import { useState } from 'octane';
import { transfer } from './transfer';
import './styles.css';

export function App() @{
  const [address, setAddress, getAddress] = useState('');
  const [result, setResult] = useState('Ready');
  const send = async () => {
    setResult('Sending…');
    try {
      setResult(await transfer(getAddress()));
    } catch (error) {
      setResult(String(error));
    }
  };
  <div class="transfer">
    <div class="title">Binary upload</div>
    <div class="details">Upload sample.bin and note.txt, then compare a view, an ArrayBuffer and a Blob byte for byte.</div>
    <input class="address" aria-label="Server URL" placeholder="Local server on port 8792" value={address} onInput={(e: any) => setAddress(typeof e === 'string' ? e : e.target.value)} />
    <button class="send" disabled={result === 'Sending…'} onClick={send}>Upload and compare</button>
    <div class="result">{result}</div>
  </div>
}
