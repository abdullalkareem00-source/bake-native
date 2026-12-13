// expect: css-inline-bidi
// target: windows

export function App() @{
  <>
    <p>שלום <span class="badge">3</span></p>
    <style>.badge { display: inline-block; }</style>
  </>
}
