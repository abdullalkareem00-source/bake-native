import { useEffect, useState } from 'react';
import { host } from '@bake-native/react';
import { Clipboard } from '../native/clipboard/Clipboard.native';
import { Linking } from '../native/linking/Linking.native';
import { Share } from '../native/share/Share.native';
import './styles.css';

// The React version of tests/system-modules-app (src/App.tsrx): the registry modules in native/
// (bake add clipboard linking share), imported from their specs.

// One button per system-module call; each result line shows what the call settled with
// ("ok: …" or "<code>: <message>"), so a device run reads it off the screen.
const show = (p: Promise<unknown>) =>
  p.then(
    (v) => 'ok: ' + (v === undefined ? '-' : JSON.stringify(v)),
    (e) => (e?.code ?? 'error') + ': ' + e?.message,
  );

export default function App() {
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
    return host.on('url', (url: unknown) => setIncoming(String(url)));
  }, []);

  return (
    <main className="page">
      <div className="row">
        <button
          onClick={() => {
            show(Clipboard.writeText('bakenative clipboard ' + (Date.now() % 1000))).then(setCopied);
          }}
        >
          Copy text
        </button>
        <span className="out">{'copy ' + copied}</span>
      </div>
      <div className="row">
        <button
          onClick={() => {
            show(Clipboard.readText()).then(setPasted);
          }}
        >
          Paste text
        </button>
        <span className="out">{'paste ' + pasted}</span>
      </div>
      <div className="row">
        <button
          onClick={() => {
            show(Linking.openURL('https://example.com/')).then(setOpened);
          }}
        >
          Open example.com
        </button>
        <span className="out">{'open ' + opened}</span>
      </div>
      <div className="row">
        <button
          onClick={() => {
            Promise.all([
              Linking.canOpenURL('https://example.com/'),
              Linking.canOpenURL('nosuchapp-bake://x'),
            ]).then((r) => setCanOpen(JSON.stringify(r)));
          }}
        >
          Can open
        </button>
        <span className="out">{'canopen ' + canOpen}</span>
      </div>
      <div className="row">
        <button
          onClick={() => {
            show(
              Share.share({ title: 'BakeNative', text: 'Have a look', url: 'https://bake-native.com/' }),
            ).then(setShared);
          }}
        >
          Share
        </button>
        <span className="out">{'share ' + shared}</span>
      </div>
      <span className="out">{'initial ' + initial}</span>
      <span className="out">{'incoming ' + incoming}</span>
    </main>
  );
}
