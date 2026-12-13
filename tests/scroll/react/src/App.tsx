import { useState } from 'react';
import '../../src/styles.css';

// The React version of tests/scroll (src/App.tsrx), on the same stylesheet: inner scroll
// containers, a header above a vertical list (overflow-y: auto), a horizontal card strip
// (overflow-x: auto), and a scrolling panel with a strip and a text field inside it. The list's
// onScroll writes its scrollTop into the header. Below them a tall block makes the page itself
// scroll, and one more container sits far below the first screen.
const ROWS = Array.from({ length: 24 }, (_, i) => i + 1);
const CARDS = Array.from({ length: 10 }, (_, i) => i + 1);
const CHIPS = Array.from({ length: 8 }, (_, i) => i + 1);
const PARAGRAPHS = [1, 2, 3, 4, 5, 6];
const TAIL = [1, 2, 3, 4, 5, 6, 7, 8];

export default function App() {
  const [top, setTop] = useState(0);

  return (
    <main className="page">
      <header className="head">
        <h1 className="title">Inner scroll</h1>
        <p className="status" data-testid="status">
          {'list scrollTop ' + top}
        </p>
      </header>
      <section className="list" data-testid="list" onScroll={(e) => setTop(Math.round(e.currentTarget.scrollTop))}>
        {ROWS.map((r) => (
          <div className="row" key={r}>
            <span className="row-n">{String(r)}</span>
            <span className="row-label">{'Row ' + r}</span>
          </div>
        ))}
      </section>
      <div className="strip" data-testid="strip">
        {CARDS.map((c) => (
          <div className="card" key={c}>
            {'Card ' + c}
          </div>
        ))}
      </div>
      <section className="panel" data-testid="panel">
        <p className="panel-text">A panel that scrolls on its own, with a strip of chips inside it.</p>
        <div className="chips">
          {CHIPS.map((c) => (
            <span className="chip" key={c}>
              {'Chip ' + c}
            </span>
          ))}
        </div>
        {PARAGRAPHS.map((r) => (
          <p className="panel-text" key={r}>
            {'Paragraph ' + r + ' of the panel, long enough to wrap onto a second line.'}
          </p>
        ))}
        <input className="field" data-testid="panel-field" placeholder="A field at the bottom" />
      </section>
      <div className="spacer">The page scrolls past this block.</div>
      <section className="tail" data-testid="tail">
        {TAIL.map((r) => (
          <div className="tail-row" key={r}>
            {'Tail row ' + r}
          </div>
        ))}
      </section>
    </main>
  );
}
