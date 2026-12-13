// modules: Share
// The Share module in native/share (bake add share).
import { Share } from '../native/share/Share.native';

export function App() @{
  <button onClick={() => { Share.share({ url: 'https://example.com' }); }}>Share</button>
}
