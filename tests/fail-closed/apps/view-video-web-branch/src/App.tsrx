// expect: (none)
// A <video> rendered only in a web branch (dead on native, tree-shaken) builds clean, and so
// does a native-only branch with what native refuses on the web side (controls).
const WEB = import.meta.env.BAKE_TARGET === 'web';

export function App() @{
  @if (WEB) {
    <video src="https://example.com/clip.mp4" controls />
  } @else {
    <p>{'Video plays on the web'}</p>
  }
}
