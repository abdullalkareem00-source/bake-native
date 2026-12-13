import { expect, test } from 'e2e';

// Radios of one group (examples/app, Controls demo: Small / Medium / Large, `name="size"`) tapped
// in turn: only the last one stays checked, as in the browser. The hosts once kept every tapped
// radio checked (iOS, Android): the core does not echo a user change back to the control, so
// its later "unchecked" (when another radio of the group was checked) looked unchanged and was
// dropped. The same rule covers a controlled checkbox that JS puts back to unchecked after a tap
// ("Share usage data"): the host must show JS's state again, not the tap.

const ORDER = ['Small', 'Large', 'Medium'];
const SIZES = ['Small', 'Medium', 'Large'];
const HELD_OFF = 'Share usage data';

/**
 * Taps the radios in ORDER (found by `role`) and checks that only the last one is checked
 * (`selected`: UI Automation reports a radio's state as SelectionItem.IsSelected).
 */
async function tapRadios(screen: any, role: string, state: 'checked' | 'selected' = 'checked') {
  for (const tapped of ORDER) {
    await screen.getByRole(role, tapped).tap();
    for (const size of SIZES) {
      const radio = screen.getByRole(role, size);
      const is = size === tapped ? expect(radio) : expect(radio).not;
      await (state === 'selected' ? is.toBeSelected() : is.toBeChecked());
    }
  }
}

/** Taps the held-off checkbox twice: JS puts it back to unchecked each time. */
async function tapHeldOff(screen: any) {
  const box = screen.getByRole('checkbox', HELD_OFF);
  await expect(box).not.toBeChecked();
  for (let i = 0; i < 2; i++) {
    await box.tap();
    await expect(box).not.toBeChecked();
  }
}

test('one checked radio per group on web', { platforms: ['web'] }, async ({ app, screen }) => {
  await app.open('/');
  await screen.getByRole('button', 'Controls').tap();
  await tapRadios(screen, 'radio');
  await tapHeldOff(screen);
});

// The brownfield app opens examples/app directly (`-BakeE2EOpen app`, as the flicker test does).
// A radio is one element that reads as a radio on iOS too (the core's node; the hosted SwiftUI
// control is hidden from accessibility).
test(
  'one checked radio per group on iOS (brownfield, UIKit)',
  { platforms: ['ios'] },
  async ({ device, screen }: any) => {
    await device.openApp('com.bakenative.examples.brownfield', {
      relaunch: true,
      launchArguments: ['-BakeE2EOpen', 'app'],
    });
    await screen.getByRole('button', 'Controls').tap();
    await screen.scrollUntilVisible(screen.getByRole('radio', 'Large'), { direction: 'down' });
    await tapRadios(screen, 'radio');
  },
);

// Android (e2e.android.config.ts): the demo app (com.bakenative.demo) with the examples/app bundle,
// Compose controls.
test('one checked radio per group on Android', { platforms: ['android'] }, async ({ app, screen }) => {
  await app.open();
  await screen.getByRole('button', 'Controls').tap();
  await screen.scrollUntilVisible(screen.getByRole('radio', 'Large'), { direction: 'down' });
  await tapRadios(screen, 'radio');
  await screen.scrollUntilVisible(screen.getByRole('checkbox', HELD_OFF), { direction: 'up' });
  await tapHeldOff(screen);
});

// Windows (e2e.windows.config.ts): the debug standalone exe, owner-drawn controls, read through UI
// Automation (windows-uia): the core tree target (windows) does not name a control by its <label>.
test('one checked radio per group on Windows', { platforms: ['windows-uia'] }, async ({ app, screen }) => {
  await app.open();
  await screen.getByRole('button', 'Controls').tap();
  await screen.getByRole('checkbox', HELD_OFF).scrollIntoView();
  await tapHeldOff(screen);
  // The radios are below the window and an off-screen UIA node is hidden to locators; the engine
  // has no swipe, so Tab moves focus (volume, theme, accent, then each radio: Small, Medium,
  // Large) and the host scrolls the focused control into view.
  const box = screen.getByRole('checkbox', HELD_OFF);
  for (let i = 0; i < 7; i++) await box.press('Tab');
  await screen.getByRole('radio', 'Large').scrollIntoView();
  await tapRadios(screen, 'radio', 'selected');
});
