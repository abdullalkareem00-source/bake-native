// expect: css-inline-white-space

export function App() @{
  <>
    <p class="keep">Label <span class="wrap">value that wraps</span> <span class="badge">3</span></p>
    <style>.keep { white-space: nowrap; } .wrap { white-space: normal; } .badge { display: inline-block; }</style>
  </>
}
