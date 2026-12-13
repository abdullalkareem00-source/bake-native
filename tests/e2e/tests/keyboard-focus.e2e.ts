import { expect, test as base } from 'e2e';
import type { KeyboardFocusDriver } from '../keyboard-focus/driver';
import { androidDriver } from '../keyboard-focus/android';
import { iosDriver } from '../keyboard-focus/ios';

// Text fields and the soft keyboard, the same scenarios and checks on Android and iOS (the fixture
// app tests/keyboard-focus; each platform's driver in keyboard-focus/). The core owns focus and
// sends one focus op for every change; the host shows the keyboard while a text field has the
// core's focus and hides it otherwise, with no keyboard state of its own. As Chromium, with a
// text field focused:
//
//   a tap on a button              focus moves there, the keyboard goes down, the button acts
//   a tap on an area with no focus focus goes to the body, the keyboard goes down
//   a tap on another field         focus moves there, the keyboard stays up, typing reaches it
//   a screen change unmounting it  the keyboard goes down
//   the field hidden               the keyboard goes down (focus fixup to the body)
//
// The keyboard's state is the platform's (Android `dumpsys input_method`, iOS the system keyboard
// in the accessibility tree), the screen's the accessibility tree's. Runs:
//   Android  e2e.android.config.ts (E2E_ANDROID_SERIAL, and E2E_ANDROID_DEVICE for a phone)
//   iOS      e2e.config.ts --target ios (E2E_IOS_DEVICE)
// Build the fixture first: node packages/cli/dist/bake.js build --root tests/keyboard-focus

const test = base.extend<{}, { kb: KeyboardFocusDriver }>({
  kb: [
    async ({ platform, device, screen }, use) => {
      await use(platform === 'android' ? await androidDriver() : iosDriver(device, screen));
    },
    { scope: 'worker' },
  ],
});

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const status = (deploys: number, second: string) => `Deploys ${deploys} / second ${second}`;

/** Polls (6 s at most) until the platform's keyboard is `want`. */
async function keyboard(kb: KeyboardFocusDriver, want: 'up' | 'down', after: string) {
  for (let i = 0; i < 30; i++) {
    if ((await kb.keyboardShown()) === (want === 'up')) return;
    await pause(200);
  }
  throw new Error(`the soft keyboard is not ${want} 6 s after ${after}`);
}

/** Polls (6 s at most) until `text` is on screen (or, with `shown` false, gone). */
async function onScreen(kb: KeyboardFocusDriver, text: string, what: string, shown = true) {
  let last: string[] = [];
  for (let i = 0; i < 30; i++) {
    last = await kb.texts();
    if (last.includes(text) === shown) return;
    await pause(200);
  }
  throw new Error(
    `${what}: "${text}" ${shown ? 'not on screen' : 'still on screen'} (${JSON.stringify(last.slice(0, 12))})`,
  );
}

/** The fixture app fresh, then `field` focused with the keyboard up. */
async function focusField(kb: KeyboardFocusDriver, field = 'Search services') {
  await kb.open();
  await keyboard(kb, 'down', 'the screen opened');
  await kb.tap(field);
  await keyboard(kb, 'up', `a tap on "${field}"`);
}

/** Every platform runs every scenario, by these names. */
const SCENARIOS: Array<{ name: string; run: (kb: KeyboardFocusDriver) => Promise<void> }> = [
  {
    name: 'a tap on a button puts the keyboard down and the button acts',
    async run(kb) {
      await focusField(kb);
      await kb.tap('Deploys');
      await keyboard(kb, 'down', 'a tap on a button');
      await onScreen(kb, status(1, 'empty'), 'the button acted');
    },
  },
  {
    name: 'a tap on an area that takes no focus puts the keyboard down',
    async run(kb) {
      await focusField(kb);
      await kb.tap('Nothing to focus here');
      await keyboard(kb, 'down', 'a tap on an area that takes no focus');
    },
  },
  {
    name: 'a tap on another field keeps the keyboard up and moves focus there',
    async run(kb) {
      await focusField(kb);
      await kb.tap('Second field');
      await pause(600);
      expect(await kb.keyboardShown(), 'the keyboard stays up from one field to the other').toBe(true);
      await kb.type('abc');
      await onScreen(kb, status(0, 'abc'), 'typing reached the second field');
    },
  },
  {
    name: 'the focused field unmounted by a screen change puts the keyboard down',
    async run(kb) {
      await focusField(kb);
      await kb.enter();
      await onScreen(kb, 'Next screen', 'Enter changed the screen');
      await keyboard(kb, 'down', 'the focused field unmounted');
    },
  },
  {
    name: 'the focused field hidden puts the keyboard down',
    async run(kb) {
      await focusField(kb, 'Second field');
      await kb.enter();
      await onScreen(kb, status(0, 'hidden'), 'Enter hid the second field');
      await keyboard(kb, 'down', 'the focused field hidden');
    },
  },
];

for (const s of SCENARIOS) {
  test(`keyboard focus: ${s.name}`, { platforms: ['android', 'ios'] }, async ({ kb }) => {
    try {
      await s.run(kb);
    } finally {
      await kb.close();
    }
  });
}
