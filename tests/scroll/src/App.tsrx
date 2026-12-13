import { useState } from 'octane';

// Inner scroll containers, the same on every target: a header above a vertical list
// (overflow-y: auto), a horizontal card strip (overflow-x: auto), and a scrolling panel with a
// strip and a text field inside it (nested scrolling, the keyboard inside an inner scroller).
// The list's onScroll writes its scrollTop into the header (the element's `scroll` event).
// Below them a tall block makes the page itself scroll, and one more container sits far below the
// first screen (iOS makes its views only when the page comes near: its extent must follow).
// Fixed px sizes only: tests/e2e/parity5 compares this screen node by node with Chromium.
const ROWS = Array.from({ length: 24 }, (_, i) => i + 1);
const CARDS = Array.from({ length: 10 }, (_, i) => i + 1);
const CHIPS = Array.from({ length: 8 }, (_, i) => i + 1);

export function App() @{
  const [top, setTop] = useState(0);

  <main class="page">
    <header class="head">
      <h1 class="title">Inner scroll</h1>
      <p class="status" data-testid="status">{'list scrollTop ' + top}</p>
    </header>
    <section class="list" data-testid="list" onScroll={(e) => setTop(Math.round(e.target.scrollTop))}>
      @for (const r of ROWS; key r) {
        <div class="row">
          <span class="row-n">{String(r)}</span>
          <span class="row-label">{'Row ' + r}</span>
        </div>
      }
    </section>
    <div class="strip" data-testid="strip">
      @for (const c of CARDS; key c) {
        <div class="card">{'Card ' + c}</div>
      }
    </div>
    <section class="panel" data-testid="panel">
      <p class="panel-text">A panel that scrolls on its own, with a strip of chips inside it.</p>
      <div class="chips">
        @for (const c of CHIPS; key c) {
          <span class="chip">{'Chip ' + c}</span>
        }
      </div>
      @for (const r of [1, 2, 3, 4, 5, 6]; key r) {
        <p class="panel-text">{'Paragraph ' + r + ' of the panel, long enough to wrap onto a second line.'}</p>
      }
      <input class="field" data-testid="panel-field" placeholder="A field at the bottom" />
    </section>
    <div class="spacer">The page scrolls past this block.</div>
    <section class="tail" data-testid="tail">
      @for (const r of [1, 2, 3, 4, 5, 6, 7, 8]; key r) {
        <div class="tail-row">{'Tail row ' + r}</div>
      }
    </section>
  </main>
}
