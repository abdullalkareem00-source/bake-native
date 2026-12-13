import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'e2e';

// The docs demo: live market (5,000 coins ticking), a fast scroll, filters, the motion gallery.
// Each target's recording is copied to docs/public/videos/showcase-<target>.<ext>.
const out = join(dirname(fileURLToPath(import.meta.url)), '../../../docs/public/videos');
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function tour(screen: any) {
  await pause(2500); // live ticks: chips flash, charts scroll, rings pulse
  await screen.swipe({ direction: 'down', momentum: 'fast' });
  await pause(900);
  await screen.swipe({ direction: 'down', momentum: 'fast' });
  await pause(1200);
  await screen.swipe({ direction: 'up', momentum: 'fast' });
  await pause(500);
  await screen.swipe({ direction: 'up', momentum: 'fast' });
  await pause(800);
  await screen.getByText('Gainers').tap();
  await pause(1300);
  await screen.getByText('Losers').tap();
  await pause(1300);
  await screen.getByText('All').tap();
  await pause(900);
  await screen.getByText('Motion').tap();
  await pause(1500);
  await screen.getByText('Aurora').tap();
  await pause(1000);
  await screen.getByText('Lagoon').tap();
  await pause(1600);
  await screen.getByText('Markets').tap();
  await pause(1500);
}

function keep(video: any, name: string) {
  mkdirSync(out, { recursive: true });
  if ('path' in video) copyFileSync(video.path, join(out, name + (video.path.endsWith('.webm') ? '.webm' : '.mp4')));
}

test('showcase on web', { platforms: ['web'], video: 'off', timeout: 120000 }, async ({ app, screen }) => {
  await app.open('/');
  await expect(screen.getByText('Portfolio')).toBeVisible();
  await app.startRecording({ name: 'showcase-web' });
  await tour(screen);
  const [video] = await app.stopRecording();
  keep(video, 'showcase-web');
});

test('showcase on iOS', { platforms: ['ios'], video: 'off', timeout: 180000 }, async ({ app, screen }) => {
  await app.open();
  await screen.getByText('Octane screen (UIKit)').tap();
  await expect(screen.getByText('Portfolio')).toBeVisible();
  await app.startRecording({ name: 'showcase-ios' });
  await tour(screen);
  const [video] = await app.stopRecording();
  keep(video, 'showcase-ios');
});
