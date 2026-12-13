import { expect } from 'e2e';
// `test` with the Android legs' `adb` worker fixture.
import { test } from '../android/fixtures.ts';
import { exampleApk } from '../android-app/build.ts';

// A text field inside a fixed Dialog and the soft keyboard, on Android (examples/android with
// shadcn, its "Invite people" Dialog: an email field above the role radios and Send invite).
// The iOS legs are tests/keyboard-dialog.e2e.ts. Runs on the PC lane (e2e.shadcn.config.ts).
//
// Chromium is the reference (`interactive-widget=resizes-visual`, its default): the keyboard
// shrinks only the visual viewport, and a focused field it covers is scrolled into view through
// the visual viewport, which pans over the layout viewport. A `fixed` box (the Dialog) does not
// move with a scroll of the page, so only that pan brings its field up. A drag pans the visual
// viewport first, even under the Dialog's scroll lock, so Send invite under the keyboard is
// reachable.
//
// The keyboard's top comes from the window manager's IME insets source (`dumpsys window`), in
// device pixels, scaled to the run's tap points.

const settle = () => new Promise((r) => setTimeout(r, 900));
type Box = { x: number; y: number; width: number; height: number };

/** The IME's top edge in device pixels while it is shown, else undefined. */
async function imeTopPx(adb: any): Promise<number | undefined> {
  if (!/mInputShown=true/.test(await adb.shell('dumpsys input_method | grep -m1 mInputShown || true')))
    return undefined;
  const dump: string = await adb.shell('dumpsys window | grep -E "type=ime|ITYPE_IME" || true');
  const m = dump.match(/(?:type=ime|ITYPE_IME)[^\n]*?frame=\[(\d+),(\d+)\]\[(\d+),(\d+)\][^\n]*?visible=true/);
  if (!m) throw new Error(`no visible IME insets source in dumpsys window:\n${dump}`);
  return Number(m[2]);
}

async function box(loc: any, what: string): Promise<Box> {
  const b = await loc.boundingBox();
  if (!b) throw new Error(`no box for ${what}`);
  return b;
}

test(
  'a field in a fixed Dialog is revealed above the keyboard, and Send invite is reachable (Android)',
  { platforms: ['android'], timeout: 600000 },
  async ({ adb, device, screen }: any) => {
    await adb.install(process.env.BAKE_ANDROID_APP_APK ?? exampleApk('shadcn'));
    await device.setAppearance('light');
    await device.openApp('com.bakenative.example', { relaunch: true });
    await settle();
    const opener = screen.getByRole('button', 'Invite people').first();
    await screen.scrollUntilVisible(opener, { direction: 'down' });
    await settle();
    await opener.tap();
    await screen.getByText('Invite to Acme').first().waitFor();
    await settle();

    // Tap points per device pixel.
    const view = await device.viewport();
    const size = (await adb.shell('wm size')).match(/(\d+)x(\d+)\s*$/);
    if (!size) throw new Error('no display size from wm size');
    const k = view.width / Number(size[1]);

    const field = screen.getByRole('textbox', 'Invite email').first();
    await field.tap();
    await settle();
    const px = await imeTopPx(adb);
    expect(px, 'the soft keyboard is up').toBeDefined();
    const top = px! * k;
    const f = await box(field, 'the email field');
    expect(f.y + f.height, `the focused field ends above the keyboard (top ${top})`).toBeLessThanOrEqual(top);
    await field.fill('kai@acme.dev');

    // Send invite: above the keyboard, or brought up by a drag on the Dialog.
    const send = screen.getByRole('button', 'Send invite').first();
    let s = await box(send, 'Send invite');
    if (s.y + s.height > top) {
      await screen.swipe({
        from: { x: view.width / 2, y: top - 20 },
        to: { x: view.width / 2, y: top - 220 },
        duration: 900,
      });
      await settle();
      s = await box(send, 'Send invite');
    }
    expect(
      s.y + s.height,
      `Send invite is above the keyboard or a drag brings it there (top ${top})`,
    ).toBeLessThanOrEqual(top);
    await send.tap();
    await expect(screen.getByText('kai@acme.dev joins as member.').first()).toBeVisible();
  },
);
