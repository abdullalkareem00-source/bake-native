// expect: css-inline-formatting

export function App() @{
  <>
    <div>Next <span class="badge">3</span><p>More</p></div>
    <style>.badge { display: inline-block; }</style>
  </>
}
