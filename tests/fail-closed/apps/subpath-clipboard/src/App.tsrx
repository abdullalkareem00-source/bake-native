// expect: module-clipboard
// target: ios
// The system modules are registry modules now (bake add clipboard, then native.Clipboard): the old
// @bake-native/octane/clipboard subpath is a build error at the import, on every target.
import { writeText } from '@bake-native/octane/clipboard';

export function App() @{
  <button onClick={() => { writeText('copied'); }}>Copy</button>
}
