import { useState } from 'react';
import { installMeasureOnlyCanvas } from '@bake-native/react';
import { Editorial } from './Editorial';
import { Bubbles } from './Bubbles';
import { Chat } from './Chat';
import '../../src/styles.css';

// The React version of examples/pretext (src/App.tsrx), on the same models and stylesheet.
// Pretext (github.com/chenglou/pretext) creates its own OffscreenCanvas to measure text. On
// native targets that canvas measures through the host's text system and draws nothing.
installMeasureOnlyCanvas();

const TABS = [
  { id: 'editorial', label: 'Editorial', on: 'tab on', off: 'tab' },
  { id: 'bubbles', label: 'Bubbles', on: 'tab on', off: 'tab' },
  { id: 'chat', label: '10k chat', on: 'tab on', off: 'tab' },
];

export default function App() {
  const [tab, setTab] = useState('editorial');
  return (
    <main className="app">
      <header className="bar">
        <div className="brand">
          <p className="eyebrow">Pretext on BakeNative</p>
          <p className="title">Text layout without a DOM</p>
        </div>
        <nav className="tabs">
          {TABS.map((t) => (
            <div
              className={tab === t.id ? t.on : t.off}
              key={t.id}
              role="button"
              aria-label={t.label}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </div>
          ))}
        </nav>
      </header>
      <section className="content">
        {tab === 'editorial' ? <Editorial /> : tab === 'bubbles' ? <Bubbles /> : <Chat />}
      </section>
    </main>
  );
}
