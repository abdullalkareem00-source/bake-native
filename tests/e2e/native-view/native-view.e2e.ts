import { expect, test } from 'e2e';

// A native view the app declares itself (examples/native-view): the platform view draws the color
// and says so with its own event ("painted: …"), reports the side it was given as its natural
// size, and answers its command ("flashed: yes"). On macOS that is the AppKit implementation
// the generated registration compiled and registered; on the web the custom element.

test.describe('app-declared native view', () => {
  test.beforeEach(async ({ app }) => {
    await app.open();
  });

  test('paints with the initial props', async ({ screen }) => {
    await expect(screen.getByTestId('painted')).toHaveText('painted: #3b82f6 64');
  });

  test('paints with the new color', async ({ screen }) => {
    await screen.getByRole('button', 'Green').tap();

    await expect(screen.getByTestId('painted')).toHaveText('painted: #16a34a 64');
  });

  test('reports the new size', async ({ screen }) => {
    const painted = screen.getByTestId('painted');
    await screen.getByRole('button', 'Green').tap();
    await painted.filter({ hasText: /^painted: #16a34a 64$/ }).waitFor();

    await screen.getByRole('button', 'Bigger').tap();

    await expect(painted).toHaveText('painted: #16a34a 96');
  });

  test('answers the flash command', async ({ screen }) => {
    await screen.getByRole('button', 'Flash').tap();

    await expect(screen.getByTestId('flashed')).toHaveText('flashed: yes');
  });
});
