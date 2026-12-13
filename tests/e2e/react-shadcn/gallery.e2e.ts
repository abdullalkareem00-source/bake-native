import { describe, expect, test } from 'e2e';
import type { Screen } from 'e2e';

// The component gallery of examples/react-shadcn: each component's page opens from the index,
// and its demo responds as the shadcn/ui docs' demo does. Each test runs on the web (Chromium and
// WebKit) and, unless it needs a pointer that hovers, on iOS (the brownfield app's React tab); the
// menu tests run on Android too.
//
// On iOS the engine reads UIKit's elements: a heading, a list, a region or a status line is
// static text, and a checkbox, switch, tab or option is a button with its selected state. `Ui` keeps that difference in one place: on iOS a page is the whole screen, a
// control is found by its role's UIKit element, and a status line by its text.

const COMPONENTS = [
  'Accordion',
  'Alert',
  'Alert Dialog',
  'Aspect Ratio',
  'Avatar',
  'Badge',
  'Breadcrumb',
  'Button',
  'Button Group',
  'Calendar',
  'Card',
  'Carousel',
  'Chart',
  'Checkbox',
  'Collapsible',
  'Command',
  'Context Menu',
  'Dialog',
  'Drawer',
  'Dropdown Menu',
  'Empty',
  'Field',
  'Hover Card',
  'Input',
  'Input OTP',
  'Item',
  'Kbd',
  'Label',
  'Menubar',
  'Native Select',
  'Navigation Menu',
  'Pagination',
  'Popover',
  'Progress',
  'Radio Group',
  'Resizable',
  'Scroll Area',
  'Select',
  'Separator',
  'Sheet',
  'Skeleton',
  'Slider',
  'Sonner',
  'Spinner',
  'Switch',
  'Table',
  'Tabs',
  'Textarea',
  'Toggle',
  'Toggle Group',
  'Tooltip',
];

const BUNDLE = 'com.bakenative.examples.brownfield';

/** ARIA roles the UIKit host draws as a button (a radio or a menu item is an element whose value
 *  names its role, which the engine reads back as that role). */
const BUTTON_ROLES = new Set(['button', 'checkbox', 'switch', 'tab', 'option']);

/** ARIA roles a native host reads as another role: a checkbox or radio menu item is a menu item
 *  with a checked state (iOS spells it "menu item, checked"; Android's MenuItem is checkable). */
const NATIVE_ROLES: Record<string, string> = { menuitemcheckbox: 'menuitem', menuitemradio: 'menuitem' };

type Scope = ReturnType<Screen['getByRole']> | Screen;

class Ui {
  constructor(
    readonly screen: Screen,
    readonly native: boolean,
    readonly device?: any,
  ) {}

  /** A control by its role and name, inside `scope` on the web. */
  get(scope: Scope, role: string, name?: string | RegExp) {
    if (!this.native) return name === undefined ? scope.getByRole(role) : scope.getByRole(role, name);
    const r = BUTTON_ROLES.has(role) ? 'button' : (NATIVE_ROLES[role] ?? role);
    return name === undefined ? this.screen.getByRole(r) : this.screen.getByRole(r, name);
  }

  /** A container (menu, dialog, alertdialog, listbox, tooltip): itself on the web, the screen on iOS. */
  within(role: string, name?: string): Scope {
    if (this.native) return this.screen;
    return name === undefined ? this.screen.getByRole(role) : this.screen.getByRole(role, name);
  }

  /** Opens a component's page from the index; returns the page (the screen on iOS). On iOS the
   *  index is scrolled until the entry shows, as the engine has no scrollIntoView. */
  async open(title: string): Promise<Scope> {
    const { screen } = this;
    if (this.native) {
      const entry = screen.getByRole('button', title);
      let swiped = false;
      for (let i = 0; i < 30 && !(await entry.isVisible()); i++) {
        await screen.swipe({ direction: 'down' });
        swiped = true;
      }
      // Let the list's deceleration end, so the tap lands on the entry and not where it was.
      if (swiped) await new Promise((r) => setTimeout(r, 800));
      await entry.tap();
      await screen.getByRole('button', 'Back to components').waitFor();
      return screen;
    }
    await screen.getByRole('list').getByRole('button', title).tap();
    const page = screen.getByRole('region', title);
    await page.getByRole('heading', { name: title, level: 2 }).waitFor();
    return page;
  }

  /** Back to the index from a page. */
  async back(page: Scope) {
    await page.getByRole('button', 'Back to components').tap();
    if (this.native) await expect(this.screen.getByRole('button', 'Back to components')).toBeHidden();
    else await (page as ReturnType<Screen['getByRole']>).waitFor({ state: 'detached' });
  }

  /** The page's status line reads `text`. */
  async status(page: Scope, text: string, filter?: string) {
    if (this.native) return expect(this.screen.getByText(text)).toBeVisible();
    const status = filter ? page.getByRole('status').filter({ hasText: filter }) : page.getByRole('status');
    return expect(status).toHaveText(text);
  }
}

/** One gallery test, on the web (the app at `/`) and, unless `webOnly`, on iOS (row
 *  react/react-shadcn of the brownfield app's React tab); with `android`, on Android too (the
 *  same row; the tests that read only buttons, menu items and text). */
function gallery(name: string, body: (ui: Ui) => Promise<void>, opts: { webOnly?: boolean; android?: boolean } = {}) {
  test(name, { platforms: ['web'] }, async ({ app, screen }) => {
    await app.open('/');
    await body(new Ui(screen, false));
  });
  if (opts.webOnly) return;
  test(`${name} (iOS)`, { platforms: ['ios'] }, async ({ device, screen }: any) => {
    await device.openApp(BUNDLE, {
      relaunch: true,
      launchArguments: ['-BakeE2EOpen', 'react/react-shadcn', '-AppleLanguages', '(en)'],
    });
    await screen.getByRole('button', 'Accordion').waitFor();
    await body(new Ui(screen, true, device));
  });
  if (!opts.android) return;
  test(`${name} (Android)`, { platforms: ['android'] }, async ({ device, screen }: any) => {
    await device.openApp(BUNDLE, {
      relaunch: true,
      launchArguments: ['-e', 'BakeE2ENoTransitions', '1', '--es', 'open', 'react/react-shadcn'],
    });
    await screen.getByRole('button', 'Accordion').waitFor();
    await body(new Ui(screen, true, device));
  });
}

describe('shadcn/ui gallery', () => {
  gallery('every component opens its page and goes back to the index', async (ui) => {
    if (!ui.native) await expect(ui.screen.getByRole('list').getByRole('button')).toHaveCount(COMPONENTS.length);
    for (const title of COMPONENTS) await ui.back(await ui.open(title));
    if (!ui.native) await expect(ui.screen.getByRole('heading', { name: 'shadcn/ui', level: 1 })).toBeVisible();
  });

  gallery('the accordion opens one section at a time', async (ui) => {
    const page = await ui.open('Accordion');
    const shipping = ui.get(page, 'button', 'What are your shipping options?');
    const returns = ui.get(page, 'button', 'What is your return policy?');
    await shipping.waitFor();
    await returns.tap();
    if (!ui.native) {
      await expect(returns).toHaveAttribute('aria-expanded', 'true');
      await expect(shipping).toHaveAttribute('aria-expanded', 'false');
    }
    await expect(page.getByText(/Returns are accepted within 30 days/)).toBeVisible();
  });

  gallery('the alert dialog runs its action', async (ui) => {
    const page = await ui.open('Alert Dialog');
    await ui.get(page, 'button', 'Delete account').tap();
    await ui.get(ui.within('alertdialog'), 'button', 'Continue').tap();
    await ui.status(page, 'Account deleted');
  });

  gallery('the calendar selects a day', async (ui) => {
    const page = await ui.open('Calendar');
    await ui.get(page, 'button', 'Friday, December 18th, 2026').tap();
    // The month caption is a status too.
    await ui.status(page, 'Selected 2026-12-18', 'Selected');
    await ui.get(page, 'button', 'Go to the Next Month').tap();
    // On iOS the month's live status repeats the caption.
    await expect(
      ui.native ? ui.screen.getByText('January 2027').first() : page.getByText('January 2027'),
    ).toBeVisible();
  });

  gallery('the carousel moves to the next slide', async (ui) => {
    const page = await ui.open('Carousel');
    const previous = ui.get(page, 'button', 'Previous slide');
    await expect(previous).toBeDisabled();
    await ui.get(page, 'button', 'Next slide').tap();
    await expect(previous).toBeEnabled();
  });

  // In the index's order: on iOS the index is only scrolled down to the next entry.
  gallery('checkbox, radio group, switch and toggle change their state', async (ui) => {
    let page = await ui.open('Checkbox');
    await ui.get(page, 'checkbox', 'Accept terms and conditions').tap();
    await ui.status(page, 'Terms accepted');
    await ui.back(page);
    page = await ui.open('Radio Group');
    await ui.get(page, 'radio', /^compact$/i).tap();
    await ui.status(page, 'Density: compact');
    await ui.back(page);
    page = await ui.open('Switch');
    await ui.get(page, 'switch', 'Airplane Mode').tap();
    await ui.status(page, 'Airplane mode on');
    await ui.back(page);
    page = await ui.open('Toggle');
    await ui.get(page, 'button', 'Toggle bold').tap();
    await ui.status(page, 'Bold on');
  });

  gallery('the toggle group keeps one alignment and several marks', async (ui) => {
    const page = await ui.open('Toggle Group');
    // Radix's single ToggleGroup is a radiogroup of radios; the multiple one a toolbar of toggles.
    await ui.get(page, 'radio', 'Align right').tap();
    await expect(ui.get(page, 'radio', 'Align right')).toBeChecked();
    await ui.get(page, 'button', 'Toggle italic').tap();
    await ui.status(page, 'Align right · bold, italic');
  });

  gallery('the collapsible shows its other repositories', async (ui) => {
    const page = await ui.open('Collapsible');
    await ui.get(page, 'button', 'Toggle repositories').tap();
    // On iOS the opened rows are one element of text.
    await expect(
      ui.native ? ui.screen.getByText(/@radix-ui\/colors/) : page.getByText('@radix-ui/colors'),
    ).toBeVisible();
  });

  gallery('the command menu filters its items', async (ui) => {
    const page = await ui.open('Command');
    // cmdk's input is a combobox: a text field on iOS.
    const input = ui.native ? ui.screen.getByRole('textbox') : page.getByRole('combobox');
    await input.fill('set');
    // On iOS an option that takes no taps is static text named with its shortcut.
    const settings = ui.native ? ui.screen.getByText('Settings ⌘S') : page.getByRole('option', 'Settings ⌘S');
    await expect(settings).toBeVisible();
    const calendar = ui.native ? ui.screen.getByText('Calendar') : page.getByRole('option', 'Calendar');
    await expect(calendar).toBeHidden();
    await input.fill('zzz');
    await expect(page.getByText('No results found.')).toBeVisible();
  });

  gallery(
    'the context menu opens on a secondary click and checks an item',
    async (ui) => {
      const page = await ui.open('Context Menu');
      const area = page.getByText('Long-press or right-click here');
      // A long press on touch screens, a right click with a mouse.
      const openMenu = () => (ui.native ? area.longPress() : area.secondaryTap());
      await openMenu();
      const colm = ui.get(ui.within('menu'), 'menuitemradio', 'Colm Tuite');
      await colm.tap();
      await expect(colm).toBeHidden();
      await openMenu();
      await expect(colm).toBeChecked();
    },
    { android: true },
  );

  gallery('the dialog saves the edited name', async (ui) => {
    const page = await ui.open('Dialog');
    await ui.get(page, 'button', 'Edit profile').tap();
    await ui.get(ui.within('dialog'), 'textbox', 'Name').fill('Colm Tuite');
    await ui.get(ui.screen, 'button', 'Save changes').tap();
    await ui.status(page, 'Name: Colm Tuite');
  });

  gallery('the drawer changes the goal and closes', async (ui) => {
    const page = await ui.open('Drawer');
    await ui.get(page, 'button', 'Open Drawer').tap();
    const drawer = ui.within('dialog', 'Move Goal');
    await ui.get(drawer, 'button', 'Increase').tap();
    await expect(drawer.getByText('360')).toBeVisible();
    await ui.get(drawer, 'button', 'Cancel').tap();
    await expect(ui.native ? ui.screen.getByText('360') : drawer).toBeHidden();
  });

  gallery(
    'the dropdown menu runs an item and checks a radio item',
    async (ui) => {
      const page = await ui.open('Dropdown Menu');
      const trigger = ui.get(page, 'button', 'Open menu');
      const billing = ui.get(ui.within('menu'), 'menuitem', 'Billing ⌘B');
      await trigger.tap();
      await billing.tap();
      await expect(billing).toBeHidden();
      await trigger.tap();
      await ui.get(ui.within('menu'), 'menuitemradio', 'Top').tap();
      await trigger.tap();
      await expect(ui.get(ui.within('menu'), 'menuitemradio', 'Top')).toBeChecked();
      const statusBar = ui.get(ui.within('menu'), 'menuitemcheckbox', 'Status Bar');
      await expect(statusBar).toBeChecked();
      await statusBar.tap();
      await ui.status(page, 'Last: Billing · Status bar off · top');
    },
    { android: true },
  );

  gallery('the field shows an error until the username is long enough', async (ui) => {
    const page = await ui.open('Field');
    await ui.get(page, 'button', 'Submit').tap();
    await expect(page.getByText('Username must be at least 2 characters.')).toBeVisible();
    await ui.get(page, 'textbox', 'Username').fill('shadcn');
    // On iOS the keyboard covers Submit, and Return keeps the field focused.
    if (ui.native) await ui.device.dismissKeyboard();
    await ui.get(page, 'button', 'Submit').tap();
    await ui.status(page, 'Saved as shadcn');
  });

  gallery('an invalid username exposes its validation error to accessibility', async (ui) => {
    const page = await ui.open('Field');
    const username = ui.get(page, 'textbox', 'Username');
    await ui.get(page, 'button', 'Submit').tap();

    if (ui.native) {
      await expect(username).toHaveValue('Username must be at least 2 characters.');
    } else {
      await expect(username).toHaveAttribute('aria-invalid', 'true');
      await expect(username).toHaveAttribute('aria-errormessage', 'form-username-error');
    }
  });

  gallery(
    'the hover card and the tooltip open on hover',
    async (ui) => {
      let page = await ui.open('Hover Card');
      await page.getByRole('button', '@nextjs').hover();
      // Radix portals the card to the end of the document, outside the page's region.
      await expect(ui.screen.getByText('Joined December 2021')).toBeVisible();
      await ui.back(page);
      page = await ui.open('Tooltip');
      await page.getByRole('button', 'Hover or focus').hover();
      await expect(ui.screen.getByRole('tooltip')).toHaveText('Add to library');
    },
    { webOnly: true },
  );

  gallery('inputs, the one-time password and the textarea take text', async (ui) => {
    let page = await ui.open('Input');
    await ui.get(page, 'textbox', 'Email').fill('m@example.com');
    await ui.status(page, 'Typed: m@example.com · —');
    await ui.get(page, 'textbox', 'Numeric amount').fill('1200');
    await ui.get(page, 'textbox', 'Phone').fill('010-1234-5678');
    await ui.get(page, 'button', 'Submit keyboard form').tap();
    await expect(page.getByText('Numeric: 1200 · Phone: 010-1234-5678 · Pass: 0 · Submitted: 1')).toBeVisible();
    await ui.back(page);
    page = await ui.open('Input OTP');
    await ui.get(page, 'textbox').pressSequentially('123456');
    await ui.status(page, 'Entered 123456');
    await ui.back(page);
    page = await ui.open('Textarea');
    await ui.get(page, 'textbox', 'Your message').fill('Hello');
    await ui.status(page, '5 characters');
  });

  gallery(
    'the menubar opens one menu at a time and checks an item',
    async (ui) => {
      const page = await ui.open('Menubar');
      // Radix's menubar triggers are menu items of the menubar (Chromium: menuitem "File").
      await ui.get(page, 'menuitem', 'File').tap();
      await expect(ui.get(ui.within('menu'), 'menuitem', 'New Tab ⌘T')).toBeVisible();
      // A press on another trigger while a menu is open opens that menu (named by its trigger).
      await ui.get(page, 'menuitem', 'Profiles').tap();
      if (!ui.native) await expect(ui.screen.getByRole('menu', 'Profiles')).toBeVisible();
      const luis = ui.get(ui.within('menu'), 'menuitemradio', 'Luis');
      await luis.tap();
      await ui.get(page, 'menuitem', 'Profiles').tap();
      await expect(luis).toBeChecked();
    },
    { android: true },
  );

  gallery('the native select, the select and the popover pick values', async (ui) => {
    let page: Scope;
    // A <select> opens the platform's picker on iOS, which the engine does not drive.
    if (!ui.native) {
      page = await ui.open('Native Select');
      await ui.get(page, 'combobox', 'Status').selectOption({ value: 'done' });
      await ui.status(page, 'Status: done');
      await ui.back(page);
    }
    page = await ui.open('Select');
    // Radix' Select trigger is a button with the combobox role.
    const fruit = ui.native
      ? ui.screen.getByRole('button', /Fruit|Select a fruit/)
      : page.getByRole('combobox', 'Fruit');
    await fruit.tap();
    await ui.get(ui.within('listbox'), 'option', 'Banana').tap();
    await ui.status(page, 'Picked banana');
    if (!ui.native) await expect(fruit).toHaveText('Banana');
    await ui.back(page);
    page = await ui.open('Popover');
    await ui.get(page, 'button', 'Open popover').tap();
    await ui.get(ui.within('dialog'), 'textbox', 'Width').fill('50%');
    await ui.status(page, 'Width: 50%');
  });

  gallery(
    'the navigation menu opens its links',
    async (ui) => {
      const page = await ui.open('Navigation Menu');
      await ui.get(page, 'button', 'Getting started').tap();
      await expect(ui.get(page, 'button', /^Installation/)).toBeVisible();
    },
    { android: true },
  );

  gallery(
    'the navigation menu closes on a press outside it',
    async (ui) => {
      const page = await ui.open('Navigation Menu');
      await ui.get(page, 'button', 'Getting started').tap();
      const link = ui.get(page, 'button', /^Installation/);
      await expect(link).toBeVisible();
      // The page's heading: text outside the menu (DismissableLayer's document pointerdown).
      const heading = ui.native
        ? ui.screen.getByRole('text', 'Navigation Menu')
        : page.getByRole('heading', { name: 'Navigation Menu', level: 2 });
      await heading.tap();
      await expect(link).toBeHidden();
    },
    { android: true },
  );

  gallery('progress and slider follow their values', async (ui) => {
    let page = await ui.open('Progress');
    await ui.get(page, 'button', '+').tap();
    // On iOS the status reads its two text nodes ("44", "%") apart (#220).
    if (ui.native) await expect(ui.screen.getByText(/^44 ?%$/)).toBeVisible();
    else await ui.status(page, '44%');
    if (!ui.native)
      await expect(page.getByRole('progressbar', 'Upload progress')).toHaveAttribute('aria-valuenow', '44');
    await ui.back(page);
    page = await ui.open('Slider');
    // On iOS a slider is an adjustable element, which only VoiceOver's swipes move: the page
    // shows both sliders and their values.
    if (ui.native) return ui.status(page, 'Volume 50 · Range 25–75');
    // Radix names a thumb only when the slider has two (Minimum, Maximum): the demo's aria-label
    // names the root, as the CLI's Slider passes it there.
    await page.getByRole('slider').first().press('ArrowRight');
    await ui.status(page, 'Volume 51 · Range 25–75');
    await page.getByRole('slider', 'Maximum').press('ArrowLeft');
    await ui.status(page, 'Volume 51 · Range 25–70');
  });

  gallery('the resizable panels share the group and a separator moves their boundary', async (ui) => {
    const page = await ui.open('Resizable');
    // shadcn's ResizablePanel wraps the primitive's Panel: each panel still takes its size.
    const one = await page.getByText('One').boundingBox();
    const three = await page.getByText('Three').boundingBox();
    expect(one.width).toBeGreaterThan(0);
    expect(three.x).toBeGreaterThan(one.x);
    if (ui.native) return;
    const separator = page.getByRole('separator').first();
    await expect(separator).toHaveAttribute('aria-valuenow', '50');
    await separator.press('ArrowRight');
    await expect(separator).toHaveAttribute('aria-valuenow', '55');
  });

  gallery('the sonner toast shows and closes', async (ui) => {
    const page = await ui.open('Sonner');
    await ui.get(page, 'button', 'Success').tap();
    const region = ui.native ? ui.screen : ui.screen.getByRole('region', /Notifications/);
    const toastText = region.getByText('Profile saved');
    await expect(toastText).toBeVisible();
    await ui.get(region, 'button', 'Dismiss').tap();
    await expect(toastText).toBeHidden();
  });

  gallery(
    'the separators draw a line across and lines between the links',
    async (ui) => {
      const page = await ui.open('Separator');
      const across = await page.getByTestId('separator-horizontal').boundingBox();
      expect(across.height).toBe(1);
      expect(across.width).toBeGreaterThan(100);
      const between = await page.getByTestId('separator-vertical').first().boundingBox();
      expect(between.width).toBe(1);
      expect(between.height).toBe(20);
      // On iOS a separator is no accessibility element, so the engine has no box to read; parity5
      // compares the drawn lines with Chromium.
    },
    { webOnly: true },
  );

  gallery('the scroll area scrolls its tags inside its box', async (ui) => {
    const page = await ui.open('Scroll Area');
    const text = (t: string) => (ui.native ? ui.screen.getByText(t) : page.getByText(t));
    const first = text('v1.2.0-beta.50');
    await expect(first).toBeVisible();
    if (ui.native) {
      // The tags past the box's height are clipped by its viewport (the accessibility tree leaves
      // them out). iOS has no scrollIntoView: a swipe inside the box scrolls its viewport.
      await expect(text('v1.2.0-beta.30')).toBeHidden();
      const b = (await first.boundingBox())!;
      const x = b.x + b.width / 2;
      await ui.screen.swipe({ from: { x, y: b.y + 220 }, to: { x, y: b.y - 200 }, duration: 600 });
      await expect(first).toBeHidden();
      await expect(ui.get(page, 'button', 'Back to components')).toBeVisible();
    } else {
      // Playwright's visibility ignores overflow clipping, so the web run measures: the box
      // scrolls its tags up while the page around it stays where it was.
      const heading = page.getByRole('heading', { name: 'Scroll Area', level: 2 });
      const headingY = (await heading.boundingBox())!.y;
      const firstY = (await first.boundingBox())!.y;
      await text('v1.2.0-beta.30').scrollIntoView();
      await expect.poll(async () => firstY - (await first.boundingBox())!.y).toBeGreaterThan(100);
      expect((await heading.boundingBox())!.y).toBe(headingY);
    }
  });
  gallery('tabs switch their panel', async (ui) => {
    const page = await ui.open('Tabs');
    await ui.get(page, 'tab', 'Password').tap();
    if (ui.native) await expect(ui.screen.getByText('Change your password here.')).toBeVisible();
    else await expect(page.getByRole('tabpanel')).toContainText('Change your password here.');
  });
});
