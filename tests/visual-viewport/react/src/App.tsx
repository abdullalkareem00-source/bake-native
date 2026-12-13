import { useEffect, useRef, useState } from 'react';

function readViewport() {
  const vv = visualViewport;
  return {
    width: vv?.width ?? 0,
    height: vv?.height ?? 0,
    offsetTop: vv?.offsetTop ?? 0,
    scale: vv?.scale ?? 1,
  };
}

// visualViewport (tests/e2e/visual-viewport): reads the deterministic no-keyboard viewport on
// initial render and subscribes to visualViewport `resize` events so keyboard show/hide shrinks
// and restores visualViewport.height.
export default function App() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [initial] = useState(() => readViewport());
  const [vv, setVv] = useState(() => readViewport());
  const [resizes, setResizes] = useState(0);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const target = visualViewport;
    if (!target) return;
    const onResize = () => {
      setVv(readViewport());
      setResizes((n) => n + 1);
    };
    target.addEventListener('resize', onResize);
    return () => target.removeEventListener('resize', onResize);
  }, []);

  const kb = Math.max(0, Math.round(initial.height - vv.height - vv.offsetTop));

  return (
    <div className="page">
      <h1 className="title">Visual viewport</h1>
      <p className="metric">{`initial: ${Math.round(initial.width)}x${Math.round(initial.height)} s=${initial.scale}`}</p>
      <p className="metric">{`vv size: ${Math.round(vv.width)}x${Math.round(vv.height)}`}</p>
      <p className="metric">{`vv scale: ${vv.scale}`}</p>
      <p className="metric">{`vv resizes: ${resizes}`}</p>
      <p className="metric">{`vv kb: ${kb}`}</p>
      <p className="metric">{`focused: ${focused ? 'yes' : 'no'}`}</p>
      <input
        ref={inputRef}
        className="field"
        aria-label="Message"
        placeholder="Type here"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      <button className="action" onClick={() => inputRef.current?.blur()}>
        Dismiss
      </button>
      <div className="scroll-spacer">
        {Array.from({ length: 16 }, (_, i) => (
          <p key={i} className="spacer-row">{`Scroll item ${i + 1}`}</p>
        ))}
      </div>
    </div>
  );
}
