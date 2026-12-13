// parity5: flex / grid layout screen. A baseline row with mixed font sizes, `order`
// with wrapping, and a grid placed by `grid-template-areas`, `grid-area` names and named lines;
// then (second part) a dense auto-placed grid with implicit minmax rows, overlapping cards whose
// paint order follows `order`, and a `last baseline` row. First, positioned layers: a sticky bar
// under an absolute menu that comes after it, a relative wrapper whose absolute popover covers
// a later in-flow box, and an absolute badge over a later in-flow row (CSS paints positioned
// boxes above in-flow ones, in document order among themselves). Built only into the app-layout variant
// (tests/e2e/parity5/variants.ts), which shows it first.

export function Layout() @{
  <main class="demo layout-demo">
    <h2 class="demo-title">Flex and grid</h2>
    <div class="layers">
      <div class="lay-sticky" data-testid="lay-sticky">Sticky bar</div>
      <div class="lay-menu" data-testid="lay-menu">Menu after it</div>
      <div class="lay-wrap">
        <div class="lay-pop" data-testid="lay-pop">Popover</div>
      </div>
      <div class="lay-after" data-testid="lay-after">Later in-flow box</div>
      <div class="lay-badge" data-testid="lay-badge">Badge</div>
      <div class="lay-row" data-testid="lay-row">Row under the badge</div>
    </div>
    <div class="ratio-calendar">
      <div class="ratio-week">
        <div></div><div></div><div></div><div></div><div></div><div></div><div></div>
      </div>
    </div>
    <div class="baseline-row">
      <span class="chip">Total</span>
      <span class="amount">$128</span>
      <span class="unit">per month</span>
      <span class="badge">save 20%</span>
    </div>
    <div class="steps">
      <div class="step done">Third (order 3)</div>
      <div class="step first">First (order -1)</div>
      <div class="step">Second</div>
      <div class="step wide">Fourth, a longer step that wraps</div>
      <div class="step">Fifth</div>
    </div>
    <div class="board">
      <div class="cell foot">Footer</div>
      <div class="cell side">Side</div>
      <div class="cell head">Header</div>
      <div class="cell body">Body text in the main area</div>
      <div class="cell note">Note</div>
    </div>
    <div class="auto-grid">
      <div class="tile wide">Wide A</div>
      <div class="tile wide">Wide B</div>
      <div class="tile">C fills the hole</div>
      <div class="tile">D</div>
      <div class="tile">E with a longer label that wraps</div>
    </div>
    <div class="stack">
      <div class="card c1" data-testid="card-one">One (order 2)</div>
      <div class="card c2" data-testid="card-two">Two</div>
      <div class="card c3" data-testid="card-three">Three (order -1)</div>
    </div>
    <div class="ends">
      <span class="end-a">The last line of this label sets the baseline</span>
      <span class="end-b">$42</span>
      <span class="end-c">per seat</span>
    </div>
    <style>
      .layout-demo { gap: 12px; }
      .layers { position: relative; width: 320px; font-size: 13px; color: #1d1d1f; }
      .lay-sticky { position: sticky; top: 0; height: 40px; background-color: #e8f0fe; }
      .lay-menu { position: absolute; left: 40px; top: 20px; width: 120px; height: 40px; background-color: #fff3b0; }
      .lay-wrap { position: relative; height: 40px; }
      .lay-pop { position: absolute; left: 200px; top: 24px; width: 110px; height: 50px; background-color: #fde2e1; }
      .lay-after { height: 40px; background-color: #d7f5dd; }
      .lay-badge { position: absolute; right: 0; top: 130px; width: 60px; height: 30px; background-color: #e5e5ea; }
      .lay-row { height: 40px; background-color: #f2f2f7; }
      .ratio-calendar { width: 196px; }
      .ratio-week { display: flex; width: 100%; }
      .ratio-week > div { width: 100%; height: 100%; aspect-ratio: 1; background-color: #d7f5dd; }
      .ratio-week > div:nth-child(even) { background-color: #e8f0fe; }
      .baseline-row { display: flex; align-items: baseline; gap: 8px; width: 320px; color: #1d1d1f; }
      .chip { font-size: 12px; padding: 2px 6px; border-radius: 6px; background-color: #e5e5ea; }
      .amount { font-size: 32px; }
      .unit { font-size: 14px; }
      .badge { align-self: flex-start; font-size: 11px; padding: 1px 4px; background-color: #fff3b0; }
      .steps { display: flex; flex-wrap: wrap; gap: 6px; width: 300px; }
      .step { width: 90px; padding: 4px; font-size: 13px; background-color: #e8f0fe; }
      .first { order: -1; }
      .done { order: 3; background-color: #d7f5dd; }
      .wide { width: 180px; order: 2; }
      .board { display: grid; width: 320px; gap: 4px; font-size: 13px;
        grid-template-areas: "head head head" "side body body" "side foot foot";
        grid-template-columns: [left] 80px [content] 1fr [mid] 1fr [right];
        grid-template-rows: 32px auto 28px; }
      .cell { padding: 4px; background-color: #f2f2f7; }
      .head { grid-area: head; }
      .side { grid-area: side; }
      .body { grid-area: body; }
      .foot { grid-area: foot; }
      .note { grid-column: mid / right; grid-row: 4; background-color: #fde2e1; }
      .auto-grid { display: grid; width: 320px; gap: 4px; font-size: 13px; grid-template-columns: repeat(3, 1fr);
        grid-auto-rows: minmax(28px, auto); grid-auto-flow: row dense; }
      .tile { padding: 4px; background-color: #e8f0fe; }
      .tile.wide { grid-column: span 2; }
      .stack { display: flex; width: 320px; }
      .card { width: 120px; padding: 6px; margin-right: -40px; font-size: 13px; background-color: #d7f5dd;
        border: 1px solid #1d1d1f; }
      .c1 { order: 2; background-color: #fff3b0; }
      .c3 { order: -1; background-color: #fde2e1; }
      .ends { display: flex; align-items: last baseline; gap: 8px; width: 320px; color: #1d1d1f; }
      .end-a { width: 150px; font-size: 13px; }
      .end-b { font-size: 28px; }
      .end-c { font-size: 12px; }
    </style>
  </main>
}
