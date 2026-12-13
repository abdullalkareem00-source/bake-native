import { useLayoutEffect, useRef, useState } from 'react';

export default function App() {
  const [width, setWidth] = useState(40);
  const lead = useRef<HTMLDivElement>(null);
  const follower = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const first = lead.current!;
    const after = follower.current!;
    const left = first.getBoundingClientRect().left;
    after.dataset.observed = [
      width,
      first.getBoundingClientRect().width,
      after.getBoundingClientRect().left - left,
      first.textContent,
    ].join(',');
  }, [width]);
  return (
    <>
      <button onClick={() => setWidth(104)}>Resize</button>
      <div style={{ display: 'flex', width: 240 }}>
        <div ref={lead} style={{ width, flexShrink: 0 }}>
          {width}
        </div>
        <div ref={follower} data-testid="layout-effect" style={{ width: 24, flexShrink: 0 }} />
      </div>
    </>
  );
}
