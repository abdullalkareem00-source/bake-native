import { expect, test } from 'e2e';
import { STRINGS } from '../../first-screen-locales/src/strings.js';

test(
  'Windows setLocale saves and clears the choice for the next launch',
  {
    platforms: ['windows-locales'],
    timeout: 120000,
    video: 'off',
  },
  async ({ app, screen, launch }) => {
    const showsAdoptedScreen = async (tag: 'en' | 'ko') => {
      await expect(screen.getByText(STRINGS[tag].title)).toBeVisible();
      await expect.poll(() => launch.adoption()).toMatchObject({ phase: 'Adopted', views_created: 0 });
    };

    await showsAdoptedScreen('en');
    await screen.getByTestId('action').tap();
    await expect(screen.getByText(STRINGS.en.saved)).toBeVisible();
    await expect(screen.getByText(STRINGS.en.title)).toBeVisible();

    await app.restart();
    await showsAdoptedScreen('ko');
    await screen.getByTestId('action').tap();
    await expect(screen.getByText(STRINGS.ko.saved)).toBeVisible();
    await expect(screen.getByText(STRINGS.ko.title)).toBeVisible();

    await app.restart();
    await showsAdoptedScreen('en');
  },
);
