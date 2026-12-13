import { expect, test } from 'e2e';

// examples/ui-sdk-showcase, the service filter: the first keystroke in the focused field inserts
// the Clear button beside it (`@if`), a <button> with element content (an icon and a label).
// - The keystroke stays typed. On iOS (and Android) the host's copy of the field's value was the
//   one from before the keystroke; the sibling made the field narrower, its reconfigure put the
//   older value back and the first character vanished.
// - The button's icon and label are laid out and drawn as Chromium does (the Rust core used to
//   drop element children of a <button>), it is a button named by its content, and a tap on it
//   (on its icon or label) clears the filter.
// Chromium is the reference (web); iOS types through the simulator's keyboard.

// `pixels`: compare the button's pixels with its baseline (web; an element screenshot of the
// simulator can stall).
async function filterFlow(screen: any, pixels: boolean) {
  const field = screen.getByRole('textbox', 'Filter services');
  await expect(field).toBeVisible();
  await expect(screen.getByRole('button', 'Clear')).toBeHidden();
  // One character first: it is the keystroke that inserts the button.
  await field.pressSequentially('c');
  await expect(screen.getByRole('button', 'Clear')).toBeVisible();
  await expect(field).toHaveValue('c');
  await field.pressSequentially('heckout', { delay: 120 });
  await expect(field).toHaveValue('checkout');
  // The rows may sit under the keyboard: matched, not necessarily in view.
  await expect(screen.getByRole('button', 'Open checkout-api')).toHaveCount(1);
  await expect(screen.getByRole('button', 'Open media-resizer')).toHaveCount(0);
  const clear = screen.getByRole('button', 'Clear');
  const box = await clear.boundingBox();
  // The icon (12 px) and the label side by side: wider than the label alone, as tall as a line.
  expect(box.width).toBeGreaterThan(40);
  expect(box.height).toBeGreaterThan(12);
  if (pixels) await expect(clear).toHaveScreenshot('clear-button.png', { maxDiffPixelRatio: 0.02 });
  await clear.tap();
  await expect(field).toHaveValue('');
  await expect(screen.getByRole('button', 'Clear')).toBeHidden();
  await expect(screen.getByRole('button', 'Open media-resizer')).toHaveCount(1);
}

test(
  'filter keeps the first keystroke, Clear draws its icon (web, Chromium)',
  { platforms: ['web'] },
  async ({ app, screen }) => {
    await app.open('/');
    await filterFlow(screen, true);
  },
);

test(
  'filter keeps the first keystroke, Clear draws its icon (iOS)',
  { platforms: ['ios'] },
  async ({ device, screen }: any) => {
    await device.openApp('com.bakenative.examples.brownfield', {
      relaunch: true,
      launchArguments: ['-BakeE2EOpen', 'ui-sdk-showcase'],
    });
    await screen.scrollUntilVisible(screen.getByRole('textbox', 'Filter services'), { direction: 'down' });
    await filterFlow(screen, false);
  },
);
