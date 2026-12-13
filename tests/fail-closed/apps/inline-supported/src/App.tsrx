// expect: (none)
// Inline formatting contexts that native lays out as Chromium does.

export function App() @{
  <>
    <p class="intro">Hello <span class="badge">new</span> world, <b class="big">bigger</b> and <small class="low">2</small>.<br />Second line <span class="pad">padded</span></p>
    <div><label>Name <input value="x" /></label></div>
    <div><span class="badge">alone</span></div>
    <style>
      .intro { text-align: center; line-height: 24px; }
      .badge { display: inline-block; padding: 2px 6px; vertical-align: middle; background-color: #eef; }
      .big { font-size: 24px; }
      .low { vertical-align: sub; font-size: 12px; }
      .pad { padding: 0 4px; border: 1px solid #000; background-color: #ffe; }
    </style>
  </>
}
