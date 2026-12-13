// expect: css-inline-static-position

export function App() @{
  <>
    <p class="row">Label <span class="badge">3</span><span class="pin">x</span></p>
    <style>.row { position: relative; } .badge { display: inline-block; } .pin { position: absolute; top: 0; }</style>
  </>
}
