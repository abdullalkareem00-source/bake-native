// parity5: an inline formatting context screen. Text runs, inline-blocks and inline
// boxes share line boxes and wrap the way Chromium does; built only into the app-inline variant
// (tests/e2e/parity5/variants.ts), which shows it first. The tags of the row sit on one line: a
// same-line space between elements is text, a line break between them is not (JSX whitespace).

export function Inline() @{
  <main class="demo inline-demo">
    <h2 class="demo-title">Inline layout</h2>
    <p class="ifc lead">Release notes <span class="pill">new</span> for the
      <b class="big">spring</b> update, with a <span class="pill pill-tall">tall badge</span> and
      text that wraps across several lines inside a narrow card.</p>
    <p class="ifc center">Centered <span class="pill">2</span> line with <span class="mark">marked text</span> that
      wraps<br />after a forced break</p>
    <p class="ifc metrics">H<span class="low">2</span>O, x<span class="high">2</span>,
      <span class="dot mid"></span> text-top, <span class="dot top"></span> top and
      <span class="dot bottom"></span> bottom.</p>
    <div class="ifc row"><span class="tag">alpha</span> <span class="tag">beta</span> <span class="tag">gamma</span> <span class="tag">delta</span> <span class="tag">epsilon</span> <span class="tag">zeta</span></div>
    <p class="ifc nested">Outer <span class="outer">nested <span class="inner">smaller <span class="pill">box</span> text</span> back</span> end.</p>
    <style>
      .inline-demo { gap: 12px; }
      .ifc { margin: 0; width: 300px; font-size: 16px; line-height: normal; color: #1d1d1f; }
      .lead { line-height: 24px; }
      .pill { display: inline-block; padding: 2px 6px; border: 1px solid #8a8a8e; border-radius: 6px; font-size: 12px; }
      .pill-tall { padding: 8px 6px; }
      .big { font-size: 24px; }
      .center { text-align: center; }
      .mark { padding: 0 4px; background-color: #fff3b0; }
      .low { vertical-align: sub; font-size: 12px; }
      .high { vertical-align: super; font-size: 12px; }
      .dot { display: inline-block; width: 12px; height: 12px; background-color: #0a84ff; }
      .mid { vertical-align: text-top; }
      .top { vertical-align: top; }
      .bottom { vertical-align: bottom; }
      .row { width: 220px; }
      .tag { display: inline-block; padding: 0 8px; margin: 2px 0; border-radius: 10px; background-color: #e5e5ea; line-height: 20px; }
      .outer { font-size: 20px; }
      .inner { font-size: 12px; }
    </style>
  </main>
}
