import { useState } from 'octane';

// The screen of the Android culling test (tests/e2e/android-app/culling.e2e.ts). The Android host
// records only the children near the screen of a box with more children than its culling threshold
// (48, NodeView.drawChild); this box holds what must never be left undrawn: a block flying in from
// 4,000 px below (a transition of transform), a nested scroller with its own 60 rows (the last one
// lime), and rows in two colors with no gaps between them (a blank band shows as background
// between them). Colors are what the test reads.
export function App() @{
  const [fly, setFly] = useState(false);
  const before = Array.from({ length: 30 }, (_, i) => i);
  const after = Array.from({ length: 50 }, (_, i) => 30 + i);
  const inner = Array.from({ length: 60 }, (_, i) => i);

  <>
    <style>
      .cull { display: flex; flex-direction: column; font-family: system-ui; }
      .go { margin: 8px; padding: 8px 12px; background: #ffcc00; }
      .big { display: flex; flex-direction: column; }
      .fly { height: 60px; background: #ff00ff; transition: transform 400ms linear; }
      .crow { height: 40px; }
      .c0 { background: #3366cc; }
      .c1 { background: #cc6633; }
      .inner { height: 300px; overflow-y: auto; display: flex; flex-direction: column; }
      .irow { height: 30px; flex-shrink: 0; background: #888888; }
      .ilast { height: 30px; flex-shrink: 0; background: #00ff00; }
    </style>
    <main class="cull">
      <button class="go" onClick={() => setFly(true)}>fly in</button>
      <div class="big">
        <div class="fly" style={{ transform: fly ? 'translateY(0px)' : 'translateY(4000px)' }} />
        @for (const i of before; key i) {
          <div class={'crow c' + (i % 2)} />
        }
        <div class="inner">
          @for (const i of inner; key i) {
            <div class={i === inner.length - 1 ? 'ilast' : 'irow'} />
          }
        </div>
        @for (const i of after; key i) {
          <div class={'crow c' + (i % 2)} />
        }
      </div>
    </main>
  </>
}
