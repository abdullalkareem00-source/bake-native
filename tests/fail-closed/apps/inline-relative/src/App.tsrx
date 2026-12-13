// expect: css-inline-relative

export function App() @{
  <>
    <p>Price <span class="up">9</span> <span class="badge">new</span></p>
    <style>.badge { display: inline-block; } .up { position: relative; top: -4px; }</style>
  </>
}
