// expect: module-share
// target: web
// The old @bake-native/octane/share subpath fails the web build too (bake's message, not Vite's resolve error).
import { share } from '@bake-native/octane/share';

export function App() @{
  <button onClick={() => { share({ url: 'https://example.com' }); }}>Share</button>
}
