import { createGetUrl } from 'fumadocs-core/source';

export const appName = 'BakeNative';
export const siteDescription =
  'Build for iOS, Android, macOS, Windows and the web with the same React or Octane components and CSS. Mobile apps can show the first screen before JavaScript starts.';
/** Production origin for canonical and Open Graph URLs; override with SITE_URL. */
export const siteUrl = (globalThis.process?.env?.SITE_URL ?? 'https://bake-native.com').replace(/\/$/, '');
export const docsRoute = '/docs';
export const docsImageRoute = '/og/docs';

export const gitConfig = {
  user: 'gronxb',
  repo: 'bake-native',
  branch: 'main',
};

/** Where the MDX sources live inside the repository (for "edit on GitHub" links). */
export const contentDir = 'docs/content/docs';

const getImageUrl = createGetUrl(docsImageRoute);

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, 'image.webp'];

  return { segments, url: getImageUrl(segments, page.locale) };
}
