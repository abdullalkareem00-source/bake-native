import assert from 'node:assert/strict';
import type { Browser } from 'playwright';

// Verify the final Shiki markup, including TSX and shell comment removal.
export async function checkLanding(browser: Browser, url: string) {
  const page = await browser.newPage({ viewport: { width: 920, height: 800 }, hasTouch: true });
  try {
    await page.route('**/*', (route) => {
      const request = route.request();
      return request.url().startsWith(url + '/') && request.resourceType() !== 'media'
        ? route.continue()
        : route.abort();
    });
    await page.goto(url);
    const code = page.locator('.lp-flow-code');
    assert.doesNotMatch((await code.allTextContents()).join('\n'), /\[!code/);
    const terminal = page.locator('.lp-flow-stage').filter({ hasText: 'Terminal' });
    assert.equal((await terminal.locator('.lp-code-hl').innerText()).trim(), 'pnpm bake add haptics');
    const example = page.locator('.lp-flow-stage').filter({ hasText: 'src/ScanCheckout.tsx' });
    const highlighted = await example.locator('.line.lp-code-hl').allTextContents();
    assert.equal(highlighted.length, 5);
    for (const target of [
      /import .*Haptics/,
      /import .*BarcodeScanner/,
      /\.notification\(/,
      /<BarcodeScanner/,
      /\.impact\(/,
    ]) {
      assert.ok(
        highlighted.some((line) => target.test(line)),
        `Missing ${target} in ${JSON.stringify(highlighted)}`,
      );
    }

    const hosts = page.getByRole('tablist', { name: 'Host targets' });
    const targets = {
      UIKit: ['BakeNativeRootView()', 'card.registerModule(', 'view.addSubview(card)', 'card.loadBundle('],
      SwiftUI: ['BakeNativeRootSurface(', 'root.fitsContent', '.frame(height:'],
      Compose: ['BakeNativeRootView(context)', 'bundleAssetPrefix', 'AndroidView('],
    };
    for (const [name, expected] of Object.entries(targets)) {
      await hosts.getByRole('tab', { name, exact: true }).click();
      const panel = page.getByRole('tabpanel', { name, exact: true });
      assert.doesNotMatch(await panel.innerText(), /\[!code/);
      const marked = panel.locator('.line.lp-code-hl');
      const lines = await marked.allTextContents();
      assert.equal(lines.length, expected.length, name);
      for (const text of expected)
        assert.ok(
          lines.some((line) => line.includes(text)),
          `${name} missed ${text}`,
        );
      assert.equal(await marked.first().evaluate((line) => getComputedStyle(line).borderLeftStyle), 'solid', name);
    }

    const input = page.getByRole('textbox', { name: 'Your app idea' });
    const examples = page.locator('.lp-idea-examples');
    await examples.waitFor();
    assert.equal(await input.getAttribute('placeholder'), null, 'animated examples must own the empty field');
    await input.focus();
    await examples.waitFor({ state: 'hidden' });
    await input.fill('Travel planner');
    await input.blur();
    assert.equal(await examples.isVisible(), false);
    await input.fill('');
    await input.blur();
    await examples.waitFor();
    assert.equal(await input.getAttribute('placeholder'), null);
    console.log('ok   landing page prompt, embedding tabs and checkout highlights');
  } finally {
    await page.close();
  }
}
