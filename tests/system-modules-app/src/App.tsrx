import { useEffect, useState } from 'octane';
import { host } from '@bake-native/octane';
import { Clipboard } from '../native/clipboard/Clipboard.native';
import { Linking } from '../native/linking/Linking.native';
import { Share } from '../native/share/Share.native';

// The registry modules in native/ (bake add clipboard linking share), imported from their specs.

// One button per system-module call; each result line shows what the call settled with
// ("ok: …" or "<code>: <message>"), so a device run reads it off the screen.
const show = (p) => p.then((v) => 'ok: ' + (v === undefined ? '-' : JSON.stringify(v)), (e) => (e?.code ?? 'error') + ': ' + e?.message);

export function App() @{
  const [copied, setCopied] = useState('');
  const [pasted, setPasted] = useState('');
  const [opened, setOpened] = useState('');
  const [canOpen, setCanOpen] = useState('');
  const [shared, setShared] = useState('');
  const [initial, setInitial] = useState('');
  const [incoming, setIncoming] = useState('none');

  useEffect(() => {
    show(Linking.getInitialURL()).then(setInitial);
    // Incoming URLs are the host's own event (BakeNativeLinking.open sends them).
    return host.on('url', (url) => setIncoming(String(url)));
  }, []);

  <>
    <style>
      .page { display: flex; flex-direction: column; gap: 10px; padding: 16px; font-family: var(--font-sans, system-ui); }
      .row { display: flex; flex-direction: column; gap: 4px; }
      button { padding: 10px 12px; border: 1px solid #888; border-radius: 8px; background: #f2f2f2; font-size: 16px; text-align: left; }
      .out { font-size: 13px; color: #333; }
    </style>
    <main class="page">
      <div class="row">
        <button onClick={() => { show(Clipboard.writeText('bakenative clipboard ' + Date.now() % 1000)).then(setCopied); }}>Copy text</button>
        <span class="out">{'copy ' + copied}</span>
      </div>
      <div class="row">
        <button onClick={() => { show(Clipboard.readText()).then(setPasted); }}>Paste text</button>
        <span class="out">{'paste ' + pasted}</span>
      </div>
      <div class="row">
        <button onClick={() => { show(Linking.openURL('https://example.com/')).then(setOpened); }}>Open example.com</button>
        <span class="out">{'open ' + opened}</span>
      </div>
      <div class="row">
        <button onClick={() => { Promise.all([Linking.canOpenURL('https://example.com/'), Linking.canOpenURL('nosuchapp-bake://x')]).then((r) => setCanOpen(JSON.stringify(r))); }}>Can open</button>
        <span class="out">{'canopen ' + canOpen}</span>
      </div>
      <div class="row">
        <button onClick={() => { show(Share.share({ title: 'BakeNative', text: 'Have a look', url: 'https://bake-native.com/' })).then(setShared); }}>Share</button>
        <span class="out">{'share ' + shared}</span>
      </div>
      <span class="out">{'initial ' + initial}</span>
      <span class="out">{'incoming ' + incoming}</span>
    </main>
  </>
}
