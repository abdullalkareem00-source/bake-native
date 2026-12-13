// expect: (none)
// target: ios
// The registry modules in native/ (bake add clipboard linking share) implement Clipboard, Linking
// and Share on ios: a native build that calls them builds clean.
import { host } from '@bake-native/octane';
import { Clipboard } from '../native/clipboard/Clipboard.native';
import { Linking } from '../native/linking/Linking.native';
import { Share } from '../native/share/Share.native';

export function App() @{
  const go = async () => {
    await Clipboard.writeText((await Clipboard.readText()) ?? '');
    if (await Linking.canOpenURL('https://example.com')) await Linking.openURL('https://example.com');
    host.on('url', (url) => { console.log(url); });
    await Share.share({ title: 'BakeNative', url: 'https://example.com' });
  };
  <button onClick={() => { go(); }}>Go</button>
}
