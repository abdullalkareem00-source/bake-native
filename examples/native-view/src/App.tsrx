import { useRef, useState } from 'octane';
import { Swatch } from '../native/views/generated/Swatch.tsrx';

// A native view the app declares itself (native/views/Swatch.view.json): the web custom element
// (native/views/Swatch.web.js) or the AppKit / UIKit view (native/views/apple/SwatchView.swift),
// registered by the generated code. "painted: …" is the view's own event (what it drew), the
// size its reported natural size; "flashed" the command's answer.
export function App() @{
  const [color, setColor] = useState('#3b82f6');
  const [side, setSide] = useState(64);
  const [painted, setPainted] = useState('none');
  const [flashed, setFlashed] = useState('no');
  const swatch = useRef(null);

  <main style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px', fontFamily: 'system-ui' }}>
    <h1 style={{ fontSize: '20px', margin: 0 }}>{'Native view'}</h1>
    <Swatch ref={swatch} testID="swatch" color={color} side={side} style={{ alignSelf: 'flex-start' }} aria-label="Swatch" onPaint={(p) => setPainted(p.color + ' ' + p.side)} />
    <p data-testid="painted">{'painted: ' + painted}</p>
    <p data-testid="flashed">{'flashed: ' + flashed}</p>
    <div style={{ display: 'flex', gap: '8px' }}>
      <button data-testid="green" onClick={() => setColor('#16a34a')}>{'Green'}</button>
      <button data-testid="bigger" onClick={() => setSide(96)}>{'Bigger'}</button>
      <button data-testid="flash" onClick={() => swatch.current?.flash().then(() => setFlashed('yes'))}>{'Flash'}</button>
    </div>
  </main>
}
