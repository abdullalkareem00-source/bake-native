// expect: css-inline-percent-edge

export function App() @{
  <>
    <p>Name <span class="tag">value</span></p>
    <style>.tag { padding: 0 5%; }</style>
  </>
}
