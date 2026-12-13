import { BOOT } from './boot.js';
import { useState } from 'octane';
import { installMeasureOnlyCanvas } from '@bake-native/octane';
import { Editorial } from './Editorial.tsrx';
import { Bubbles } from './Bubbles.tsrx';
import { Chat } from './Chat.tsrx';

// Pretext (github.com/chenglou/pretext) creates its own OffscreenCanvas to measure text. On
// native targets that canvas measures through the host's text system and draws nothing.
installMeasureOnlyCanvas();
void BOOT;

const TABS = [
  { id: 'editorial', label: 'Editorial', on: 'tab on', off: 'tab' },
  { id: 'bubbles', label: 'Bubbles', on: 'tab on', off: 'tab' },
  { id: 'chat', label: '10k chat', on: 'tab on', off: 'tab' },
];

export function App() @{
  const [tab, setTab] = useState('editorial');
  <main class="app">
    <header class="bar">
      <div class="brand">
        <p class="eyebrow">Pretext on BakeNative</p>
        <p class="title">Text layout without a DOM</p>
      </div>
      <nav class="tabs">
        @for (const t of TABS; key t.id) {
          <div class={tab === t.id ? t.on : t.off} role="button" aria-label={t.label} onClick={() => setTab(t.id)}>{t.label}</div>
        }
      </nav>
    </header>
    <section class="content">
      @if (tab === 'editorial') {
        <Editorial />
      } @else if (tab === 'bubbles') {
        <Bubbles />
      } @else {
        <Chat />
      }
    </section>
  </main>
}
