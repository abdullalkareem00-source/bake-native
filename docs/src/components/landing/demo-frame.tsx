'use client';

import { useEffect, useState } from 'react';

const DEMO_URL = '/demo/index.html';

type State = 'loading' | 'ready' | 'missing';

/** The real examples/app web build in an iframe, with loading and missing states. */
export function DemoFrame() {
  const [state, setState] = useState<State>('loading');

  useEffect(() => {
    let cancelled = false;
    fetch(DEMO_URL, { method: 'HEAD' })
      .then((res) => {
        if (!cancelled && !res.ok) setState('missing');
      })
      .catch(() => {
        if (!cancelled) setState('missing');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="lp-browser-body">
      {state !== 'ready' && (
        <div className="lp-browser-fallback" role="status">
          {state === 'loading' ? (
            <p className="lp-caption">Loading the example app…</p>
          ) : (
            <>
              <p className="lp-caption">The gallery is unavailable.</p>
              <p className="lp-caption">
                <a href="https://github.com/gronxb/bake-native/tree/main/examples/app">Browse the example on GitHub</a>.
              </p>
            </>
          )}
        </div>
      )}
      {state !== 'missing' && (
        <iframe
          src={DEMO_URL}
          title="Octane example app, web build"
          className="lp-browser-frame"
          style={{ opacity: state === 'ready' ? 1 : 0 }}
          onLoad={() => setState((s) => (s === 'missing' ? s : 'ready'))}
        />
      )}
    </div>
  );
}
