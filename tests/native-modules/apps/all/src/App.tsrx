// modules: Clipboard, Linking, Share
// The registry modules in native/ (bake add clipboard linking share).
import { Clipboard } from '../native/clipboard/Clipboard.native';
import { Linking } from '../native/linking/Linking.native';
import { Share } from '../native/share/Share.native';

export function App() @{
  <div style={{ display: "flex" }}>
    <button onClick={() => { Clipboard.writeText('hi'); }}>Copy</button>
    <button onClick={() => { Linking.openURL('https://example.com'); }}>Open</button>
    <button onClick={() => { Share.share({ text: 'hi' }); }}>Share</button>
  </div>
}
