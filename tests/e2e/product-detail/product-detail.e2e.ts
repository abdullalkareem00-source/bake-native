import { readFileSync } from 'node:fs';
import { expect, test } from 'e2e';
import { PNG } from 'pngjs';
import { type Fixtures, openScenario, scenarioTags } from '../scenarios';

function cover(red: number, green: number, blue: number) {
  const png = new PNG({ width: 2, height: 2 });
  png.data.fill(Buffer.from([red, green, blue, 255]));
  return 'data:image/png;base64,' + PNG.sync.write(png).toString('base64');
}

function centerColor(path: string): number[] {
  const { width, height, data } = PNG.sync.read(readFileSync(path));
  const offset = (Math.floor(height / 2) * width + Math.floor(width / 2)) * 4;
  return [...data.subarray(offset, offset + 3)];
}

const launch = {
  screen: '/product',
  screenParams: {
    id: '80',
    title: 'Weekend offer',
    imageUrl: cover(220, 38, 38),
  },
};

test(
  'binds the title and cover to the baked skeleton without Hermes',
  { tags: scenarioTags('product-detail'), platforms: ['ios', 'android'] },
  async ({ app, device, platform, screen }: Fixtures) => {
    await openScenario({ app, device, platform }, 'product-detail', { ...launch, holdHydration: true });
    await expect(screen.getByText('Weekend offer')).toBeVisible();
    await expect(screen.getByText('Loading details…')).toBeVisible();
    await expect(screen.getByRole('button', 'Next')).toBeHidden();
    await expect(screen.getByRole('image').first()).toBeVisible();
  },
);

test(
  'paints the exact cover supplied by the link before Hermes starts',
  { tags: [...scenarioTags('product-detail'), 'parity'], platforms: ['ios', 'android'] },
  async ({ app, device, platform, screen }: Fixtures) => {
    await openScenario({ app, device, platform }, 'product-detail', { ...launch, holdHydration: true });
    const photo = screen.getByRole('image').first();
    await expect(photo).toBeVisible();
    const [red, green, blue] = centerColor(await photo.screenshot('product-preview'));
    expect(red).toBeGreaterThan(180);
    expect(Math.max(green, blue)).toBeLessThan(80);
  },
);

test(
  'fetches the linked product and pages through its photos',
  { tags: scenarioTags('product-detail') },
  async ({ app, device, platform, screen }: Fixtures) => {
    await openScenario({ app, device, platform }, 'product-detail', launch);
    await expect(screen.getByText('Huawei Matebook X Pro')).toBeVisible({ timeout: 15000 });
    await expect(screen.getByText('$1399.99')).toBeVisible();
    await expect(screen.getByText('Loading details…')).toBeHidden();
    await expect(screen.getByText('Weekend offer')).toBeHidden();
    await expect(screen.getByText('1 / 3')).toBeVisible();
    const photo = screen.getByRole('image').first();
    const box = (await photo.boundingBox())!;
    const y = box.y + box.height / 2;
    await screen.swipe({
      from: { x: box.x + box.width * 0.8, y },
      to: { x: box.x + box.width * 0.2, y },
      duration: 350,
    });
    await expect(screen.getByText('2 / 3')).toBeVisible();
    await screen.getByRole('button', 'Previous').tap();
    await expect(screen.getByText('1 / 3')).toBeVisible();
    await screen.getByRole('button', 'Next').tap();
    await expect(screen.getByText('2 / 3')).toBeVisible();
  },
);

test(
  'keeps the linked cover on failure and replaces it with the returned photos on retry',
  { tags: scenarioTags('product-detail'), platforms: ['web'] },
  async ({ app, browser, platform, screen }: Fixtures) => {
    const endpoint = 'https://dummyjson.com/products/80';
    await browser!.route(endpoint, (route) => route.abort());
    await openScenario({ app, platform }, 'product-detail', launch);
    await expect(screen.getByText('Could not load product details.')).toBeVisible();
    const photo = screen.getByRole('image').first();
    const displayed = async () => centerColor(await photo.screenshot('product-photo'));
    await expect.poll(displayed).toEqual([220, 38, 38]);

    const images = [cover(30, 120, 60), cover(40, 80, 210)];
    await browser!.unroute(endpoint);
    await browser!.route(endpoint, (route) =>
      route.fulfill({
        json: { title: 'Studio edition', price: 99, description: 'Two views', images },
      }),
    );
    await screen.getByRole('button', 'Try again').tap();
    await expect(screen.getByText('Studio edition')).toBeVisible();
    await expect.poll(displayed).toEqual([30, 120, 60]);
    await screen.getByRole('button', 'Next').tap();
    await expect.poll(displayed).toEqual([40, 80, 210]);
  },
);
