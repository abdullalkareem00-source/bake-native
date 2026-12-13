import { Header } from '@bake-native/react/ui';
import { SafeAreaView } from '@bake-native/react';
import '../../src/styles.css';

// The React version of tests/safe-area (src/App.tsrx), on the same stylesheet:
// env(safe-area-inset-*) on a screen drawn edge to edge. The header's color reaches under the
// status bar and its title sits `env(safe-area-inset-top)` below the top; rows clear a landscape
// notch on either side; the composer ends above the home indicator and its field must stay above
// the keyboard.
const ROWS = Array.from({ length: 8 }, (_, i) => i + 1);

export default function App() {
  return (
    <main className="page">
      <Header title="Safe area" hidden />
      <SafeAreaView edges={['top']} className="bar" testID="bar">
        <h1 className="title">Safe area</h1>
      </SafeAreaView>
      <section className="rows">
        {ROWS.map((r) => (
          <div className="row" data-testid={'row-' + r} key={r}>
            {'Row ' + r}
          </div>
        ))}
      </section>
      <form className="composer" data-testid="composer">
        <input className="field" data-testid="field" placeholder="Message" />
      </form>
    </main>
  );
}
