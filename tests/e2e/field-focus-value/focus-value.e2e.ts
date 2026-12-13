import { expect, test } from 'e2e';

// tests/field-focus-value: a text field focused as it opens (a dialog with an autofocused input,
// as shadcn/ui's Dialog and Sheet open) takes the focus and shows the value it was given, as in
// Chromium. On iOS it once showed an empty field: the host made the field first responder before
// the buffer's text was on it, and the focus it reported back carried that empty text as the
// field's value. On Android the field never took the focus: the host moved the focus while it
// read the buffer, before it created the field's EditText, and the keyboard stayed down.

const BUNDLE = 'com.bakenative.examples.brownfield';

async function focusedFieldKeepsItsValue(screen: any, { focused }: { focused: boolean }) {
  await expect(screen.getByText('Name: Pedro Duarte')).toBeVisible();
  await screen.getByRole('button', 'Edit name').tap();
  const field = screen.getByRole('textbox', 'Name');
  await expect(field).toHaveValue('Pedro Duarte');
  if (focused) await expect(field, 'the field focused as it opens has the focus').toBeFocused();
  await screen.getByRole('button', 'Done').tap();
  await expect(screen.getByText('Name: Pedro Duarte')).toBeVisible();
}

test('a field focused as it opens shows its value (Chromium)', { platforms: ['web'] }, async ({ app, screen }) => {
  await app.open('/');
  await focusedFieldKeepsItsValue(screen, { focused: true });
});

// The focus check has not run on iOS yet: the value only.
test('a field focused as it opens shows its value (iOS)', { platforms: ['ios'] }, async ({ device, screen }: any) => {
  await device.openApp(BUNDLE, {
    relaunch: true,
    launchArguments: ['-BakeE2EOpen', 'field-focus-value', '-AppleLanguages', '(en)'],
  });
  await focusedFieldKeepsItsValue(screen, { focused: false });
});

// The Brownfield app's Octane row octane/field-focus-value.
test(
  'a field focused as it opens takes the focus and shows its value (Android)',
  { platforms: ['android'] },
  async ({ device, screen }: any) => {
    await device.openApp(BUNDLE, {
      relaunch: true,
      launchArguments: ['-e', 'BakeE2ENoTransitions', '1', '--es', 'open', 'octane/field-focus-value'],
    });
    await focusedFieldKeepsItsValue(screen, { focused: true });
  },
);
