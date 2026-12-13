import { useState } from 'octane';
import { Starter } from './Starter.tsrx';
import { Transit } from './Transit.tsrx';
import { Todo } from './Todo.tsrx';
import { Stats } from './Stats.tsrx';
import { Controls } from './Controls.tsrx';

// The demo gallery: one app bar with a switcher, one demo below it.
// The first screen is baked at build time, so the default must stay a constant.
const DEFAULT_DEMO = 'starter';

const DEMOS = [
  { id: 'starter', label: 'Starter' },
  { id: 'transit', label: 'Transit' },
  { id: 'todo', label: 'Todo' },
  { id: 'stats', label: 'Stats' },
  { id: 'controls', label: 'Controls' },
];

export function App() @{
  const [demo, setDemo] = useState(DEFAULT_DEMO);

  <div class="app">
    <header class="appbar">
      <div class="brand-row">
        <h1 class="brand">BakeNative</h1>
        <p class="brand-note">One .tsrx app on web, macOS and iOS</p>
      </div>
      <nav class="segmented seg-5" aria-label="Demos">
        @for (const d of DEMOS; key d.id) {
          <button
            class={d.id === demo ? 'segment segment-on' : 'segment'}
            aria-pressed={d.id === demo ? 'true' : 'false'}
            onClick={() => setDemo(d.id)}
          >
            {d.label as string}
          </button>
        }
      </nav>
    </header>
    @switch (demo) {
      @case 'transit': {
        <Transit />
      }
      @case 'todo': {
        <Todo />
      }
      @case 'stats': {
        <Stats />
      }
      @case 'controls': {
        <Controls />
      }
      @default: {
        <Starter />
      }
    }
  </div>
}
