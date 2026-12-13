import { test } from '@e2e-dev/web';
import { expect } from 'e2e';

test.describe('SafeAreaView', () => {
  test('the header uses the viewport top inset on one div', async ({ app, screen, browser }) => {
    await app.open('/');
    await screen.getByTestId('bar').waitFor();

    const padding = await browser.evaluate(() => {
      const bar = document.querySelector<HTMLElement>('[data-testid="bar"]')!;
      bar.style.setProperty('--reference-inset', 'env(safe-area-inset-top)');
      const computed = getComputedStyle(bar);
      return {
        tag: bar.localName,
        child: bar.firstElementChild?.localName,
        inline: bar.style.paddingTop,
        actual: computed.paddingTop,
        expected: computed.getPropertyValue('--reference-inset').trim(),
      };
    });

    expect(padding).toEqual({
      tag: 'div',
      child: 'h1',
      inline: 'env(safe-area-inset-top)',
      actual: '0px',
      expected: '0px',
    });
  });
});
