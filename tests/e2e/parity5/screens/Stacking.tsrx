// parity5: stacking (CSS 2.1 Appendix E, as Chromium paints it). z-index among siblings by value
// with a negative one under the in-flow boxes of its stacking context; a z-index menu inside a
// relative wrapper that is not a stacking context, above the later card; the same menu trapped
// in wrappers that are stacking contexts (opacity, transform, isolation, z-index 0), under a later
// z-index 1 box; an in-flow box with opacity painting over the next in-flow box; flex items
// whose z-index beats `order`. Built only into the app-stacking variant
// (tests/e2e/parity5/variants.ts), which shows it first.

export function Stacking() @{
  <main class="demo stacking-demo">
    <h2 class="demo-title">Stacking</h2>
    <div class="st-row">
      <div class="st-box st-a" data-testid="st-a">z 3</div>
      <div class="st-box st-b" data-testid="st-b">z 1</div>
      <div class="st-box st-c" data-testid="st-c">z 2</div>
      <div class="st-neg" data-testid="st-neg">z -1 under</div>
      <div class="st-flow" data-testid="st-flow">In-flow box</div>
    </div>
    <div class="st-wrap">
      <div class="st-menu" data-testid="st-menu">z 10 menu</div>
    </div>
    <div class="st-card" data-testid="st-card">Relative card after the wrapper</div>
    <div class="st-traps">
      <div class="st-trap st-op">
        <div class="st-in" data-testid="st-in-op">z 10, opacity</div>
      </div>
      <div class="st-trap st-tr">
        <div class="st-in" data-testid="st-in-tr">z 10, transform</div>
      </div>
      <div class="st-trap st-iso">
        <div class="st-in" data-testid="st-in-iso">z 10, isolation</div>
      </div>
      <div class="st-trap st-z0">
        <div class="st-in" data-testid="st-in-z0">z 10, z 0</div>
      </div>
      <div class="st-cover" data-testid="st-cover">z 1 cover</div>
    </div>
    <div class="st-fade" data-testid="st-fade">Opacity 0.9, painted later</div>
    <div class="st-next" data-testid="st-next">Next in-flow box</div>
    <div class="st-flex">
      <div class="st-fi st-f1" data-testid="st-f1">z 2 first</div>
      <div class="st-fi st-f2" data-testid="st-f2">order -1</div>
      <div class="st-fi st-f3" data-testid="st-f3">plain</div>
    </div>
    <style>
      .stacking-demo { gap: 12px; }
      .st-row { position: relative; isolation: isolate; width: 300px; height: 140px; font-size: 12px; color: #1d1d1f; background-color: #f2f2f7; }
      .st-box { position: absolute; width: 90px; height: 60px; }
      .st-a { left: 10px; top: 10px; z-index: 3; background-color: #fde2e1; }
      .st-b { left: 40px; top: 30px; z-index: 1; background-color: #e8f0fe; }
      .st-c { left: 70px; top: 50px; z-index: 2; background-color: #d7f5dd; }
      .st-neg { position: absolute; left: 180px; top: 20px; width: 100px; height: 100px; z-index: -1; background-color: #fff3b0; }
      .st-flow { margin: 60px 0 0 150px; width: 100px; height: 40px; background-color: #e5e5ea; }
      .st-wrap { position: relative; width: 300px; height: 30px; font-size: 12px; background-color: #f2f2f7; }
      .st-menu { position: absolute; left: 20px; top: 16px; width: 120px; height: 50px; z-index: 10; background-color: #fde2e1; }
      .st-card { position: relative; width: 300px; height: 50px; font-size: 12px; background-color: #e8f0fe; }
      .st-traps { position: relative; width: 300px; height: 90px; font-size: 11px; }
      .st-trap { position: absolute; top: 0; width: 70px; height: 30px; background-color: #f2f2f7; }
      .st-op { left: 0; opacity: 0.95; }
      .st-tr { left: 75px; transform: translateX(0px); }
      .st-iso { left: 150px; isolation: isolate; }
      .st-z0 { left: 225px; z-index: 0; }
      .st-in { position: relative; z-index: 10; top: 20px; width: 70px; height: 40px; background-color: #d7f5dd; }
      .st-cover { position: absolute; left: 0; top: 40px; width: 300px; height: 40px; z-index: 1; background-color: #fff3b0; }
      .st-fade { width: 200px; height: 40px; opacity: 0.9; font-size: 12px; background-color: #e5e5ea; }
      .st-next { width: 260px; height: 40px; margin-top: -20px; font-size: 12px; background-color: #e8f0fe; }
      .st-flex { display: flex; width: 300px; font-size: 12px; }
      .st-fi { width: 110px; height: 40px; }
      .st-f1 { position: relative; z-index: 2; margin-right: -30px; background-color: #fde2e1; }
      .st-f2 { order: -1; margin-right: -30px; background-color: #d7f5dd; }
      .st-f3 { background-color: #e8f0fe; }
    </style>
  </main>
}
