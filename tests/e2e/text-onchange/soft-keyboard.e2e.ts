import { expect, test } from 'e2e';
import type { App, Device, Screen } from 'e2e';
import { checkAndroidSerial, createAdb } from '@bake-native/testing/adb';

type Fixtures = { app: App; device: Device; platform: string; screen: Screen };

// The emulator's agent-device session defaults to a headless test IME. These tests
// have to tap Gboard itself, not use its text-injection API.
async function withKeyboard(app: App, platform: string, run: () => Promise<void>) {
  await app.open();
  if (platform !== 'android') return run();
  const serial = checkAndroidSerial(process.env.E2E_ANDROID_SERIAL);
  const adb = createAdb({ serial, server: process.env.E2E_ADB_SERVER_SOCKET });
  const previous = (await adb.shell('settings get secure default_input_method')).trim();
  const installed = (await adb.shell('ime list -s')).split(/\s+/).filter(Boolean);
  const gboard = 'com.google.android.inputmethod.latin/com.android.inputmethod.latin.LatinIME';
  const switched = installed.includes(gboard);
  if (switched) await adb.shell('ime set ' + gboard);
  try {
    await run();
  } finally {
    if (switched && /^[\w.$]+\/[\w.$]+$/.test(previous) && previous !== gboard) await adb.shell('ime set ' + previous);
  }
}

for (const [label, value] of [
  ['Name', 'field'],
  ['Notes', 'area'],
]) {
  test(`soft keyboard on ${label} reports edits before changing the field`, async ({
    app,
    device,
    platform,
    screen,
  }: Fixtures) => {
    await withKeyboard(app, platform, async () => {
      const field = screen.getByRole('textbox', label);
      const key = (name: RegExp) => screen.getByLabel(name).first();
      // Android exposes the actual trace in a text child of the test-id node.
      const expectTrace = (text: string | RegExp) =>
        expect(screen.getByText(text, { exact: true }).first()).toBeVisible();
      // Tall IMEs (e.g. Samsung Keyboard on phones) can cover the lower controls; dismiss the IME
      // only if the target button is currently hidden underneath it.
      const tapControl = async (text: string) => {
        const btn = screen.getByText(text);
        if (platform === 'android' && !(await btn.isVisible().catch(() => false))) {
          await device.back();
        }
        await btn.tap();
      };
      await field.tap();
      const backspace = platform === 'ios' ? /^delete$/i : /^(delete|backspace|지우기)$/i;
      await key(backspace).tap();
      const emptyBackspace =
        platform === 'ios'
          ? 'D:Backspace:Backspace:8 U:Backspace'
          : 'D:Backspace:Backspace:8 B:deleteContentBackward:null U:Backspace';
      await expectTrace(emptyBackspace);
      await field.tap();
      if (platform === 'android') {
        // Non-English default keyboards (e.g. Samsung Keyboard on Korean devices) may open on a
        // non-Latin layout; switch to English if the language-switch key is present.
        const toEnglish = screen.getByLabel(/^영어.*변경$/).first();
        if (await toEnglish.isVisible().catch(() => false)) {
          await toEnglish.tap();
        }
      }
      await key(/^a$/i).tap();
      await expect(screen.getByText(`${value}: a`)).toBeVisible();
      const android = platform === 'android';
      // Gboard can re-mark a word on refocus. Use a numeric field for the cancelable edits.
      await tapControl(android ? 'Use digits' : 'Block key');
      const inserted = (letter: string) => {
        if (!android) {
          const upper = letter.toUpperCase();
          return `D:${letter}:Key${upper}:${upper.charCodeAt(0)} B:insertText:${letter} I:insertText:${letter} U:${letter}`;
        }
        const text = `B:insertText:${letter} I:insertText:${letter}`;
        const traces = [
          `D:Unidentified::229 ${text} U:Unidentified`,
          `D:Process::229 C:${letter} B:insertCompositionText:${letter} I:insertCompositionText:${letter} U:Process(?: E:${letter})?`,
        ];
        if (/^\d$/.test(letter)) traces.push(`D:${letter}:Digit${letter}:${letter.charCodeAt(0)} ${text} U:${letter}`);
        return new RegExp(`^(?:${traces.join('|')})$`);
      };
      await expectTrace(inserted('a'));
      if (android) await tapControl('Block key');
      const original = android ? '1' : 'a';

      const deletion = (events = '') =>
        platform === 'ios'
          ? `D:Backspace:Backspace:8${events} U:Backspace`
          : new RegExp(
              `^(?:D:Backspace:Backspace:8${events} U:Backspace|D:Unidentified::229${events} U:Unidentified)$`,
            );
      await field.tap();
      await key(backspace).tap();
      await expectTrace(deletion());
      await expect(screen.getByText(`${value}: ${original}`)).toBeVisible();

      await tapControl('Block edit');
      await field.tap();
      await key(backspace).tap();
      const beforeDelete = ' B:deleteContentBackward:null';
      await expectTrace(deletion(beforeDelete));
      await expect(screen.getByText(`${value}: ${original}`)).toBeVisible();

      // JS replaces a controlled value while handling a key. It must not re-enter the IME
      // gate or emit an input of its own, and the next real user key must not be lost.
      await tapControl('Set value on key');
      await field.tap();
      await key(backspace).tap();
      await expectTrace(deletion());
      const replacement = android ? '2' : 'x';
      const next = android ? '3' : 'e';
      await expect(screen.getByText(`${value}: ${replacement}`)).toBeVisible();
      await key(new RegExp(`^${next}$`, 'i')).tap();
      await expect(screen.getByText(`${value}: ${replacement}${next}`)).toBeVisible();
      await expectTrace(inserted(next));

      await key(backspace).tap();
      await expectTrace(deletion(beforeDelete + ' I:deleteContentBackward:null'));
      await expect(screen.getByText(`${value}: ${replacement}`)).toBeVisible();
      if (label === 'Notes') {
        if (android) {
          await tapControl('Use letters');
          await field.tap();
        }
        await key(/^(return|enter|엔터|줄바꿈|완료)$/i).tap();
        await expectTrace('D:Enter:Enter:13 B:insertLineBreak:null I:insertLineBreak:null U:Enter');
      }
    });
  });
}

test('soft keyboard uses the email layout, no automatic capitalization, and Send', async ({
  app,
  device,
  platform,
  screen,
}: Fixtures) => {
  await withKeyboard(app, platform, async () => {
    const field = screen.getByRole('textbox', 'Keyboard traits');
    await field.tap();
    await expect(screen.getByLabel(/^@$/).first()).toBeVisible();
    await screen
      .getByLabel(/^(send|보내기)$/i)
      .first()
      .tap();
    const keysLine = screen.getByText('keys: traits:D:Enter traits:U:Enter', { exact: true }).first();
    if (platform === 'android' && !(await keysLine.isVisible().catch(() => false))) {
      await device.back();
    }
    await expect(keysLine).toBeVisible();
    await field.tap();
    await screen.getByLabel(/^a$/i).first().tap();
    await expect(screen.getByText('traits: a')).toBeVisible();
  });
});
