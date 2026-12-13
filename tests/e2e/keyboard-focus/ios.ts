// The keyboard-focus driver on iOS (driver.ts), the simulator of the run (E2E_IOS_DEVICE) through
// agent-device, as tests/keyboard-dialog.e2e.ts:
//   keyboard   the system keyboard in agent-device's accessibility snapshot (a `Keyboard` node)
//   screen     the same snapshot (label / value / placeholder of every node)
//   input      e2e's `screen.tapAt` at a node's center, agent-device `type` / `keyboard enter`
//
// Runs on the iPhone simulator with examples/ios-brownfield built for the fixture
// (BAKE_APP=tests/keyboard-focus examples/ios-brownfield/build-octane.sh), which opens it through
// `-BakeE2EOpen keyboard-focus`. The scenarios and the checks are tests/keyboard-focus.e2e.ts's,
// the same on every target.
import { iosAction } from '../ios-target';
import type { KeyboardFocusDriver } from './driver';

const APP = 'com.bakenative.examples.brownfield';

type Node = {
  type?: string;
  label?: string;
  value?: string;
  placeholder?: string;
  rect?: { x: number; y: number; width: number; height: number };
};

function nodes(): Node[] {
  return JSON.parse(iosAction(['snapshot', '--json'])).data.nodes as Node[];
}

const names = (n: Node) => [n.label, n.value, n.placeholder].filter((s): s is string => !!s);

export function iosDriver(device: any, screen: any): KeyboardFocusDriver {
  return {
    async open() {
      await device.openApp(APP, { relaunch: true, launchArguments: ['-BakeE2EOpen', 'keyboard-focus'] });
    },
    async tap(label) {
      const all = nodes();
      const n = all.find((x) => x.type !== 'Keyboard' && names(x).includes(label) && x.rect);
      if (!n?.rect) throw new Error(`no "${label}" on screen`);
      // The center of the part the keyboard leaves visible: a tall area's center can be under
      // the keyboard, and a tap there types a key.
      const kb = all.find((x) => x.type === 'Keyboard' && (x.rect?.height ?? 0) > 100)?.rect;
      const bottom = kb ? Math.min(n.rect.y + n.rect.height, kb.y) : n.rect.y + n.rect.height;
      if (bottom <= n.rect.y) throw new Error(`"${label}" is under the keyboard`);
      await screen.tapAt({ x: n.rect.x + n.rect.width / 2, y: (n.rect.y + bottom) / 2 });
    },
    async type(text) {
      iosAction(['type', text]);
    },
    async enter() {
      iosAction(['keyboard', 'enter']);
    },
    async keyboardShown() {
      return nodes().some((n) => n.type === 'Keyboard' && (n.rect?.height ?? 0) > 100);
    },
    async texts() {
      return nodes()
        .filter((n) => n.type !== 'Keyboard')
        .flatMap(names);
    },
    async close() {
      await device.terminateApp?.(APP);
    },
  };
}
