// parity5 `images` screen: photo.webp (lossless) from photo.png, encoded by Chromium.
//   node tests/e2e/parity5/screens/images/generate-webp.ts
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../../../package.json', import.meta.url));
const { chromium } = require('playwright');
const png = await readFile(new URL('./photo.png', import.meta.url));
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const b64 = await page.evaluate(
    async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      return c.toDataURL('image/webp', 1).split(',')[1];
    },
    `data:image/png;base64,${png.toString('base64')}`,
  );
  await writeFile(new URL('./photo.webp', import.meta.url), Buffer.from(b64, 'base64'));
  console.log('photo.webp');
} finally {
  await browser.close();
}
