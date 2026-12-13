/**
 * The tag this screen renders in, from the app's `locales` in `bake.config.ts`. A saved app
 * choice takes precedence over the user's preferred languages. If none matches, the first
 * declared locale is used. The tag stays fixed for the life of the screen and matches the
 * locale used to bake its first screen. Use it to initialize a translation table synchronously.
 */
export function locale(): string;

/** The document's writing direction, `'rtl'` or `'ltr'`. It defaults to the direction of {@link locale}. */
export function dir(): 'ltr' | 'rtl';

/** The tag of `supported` a user with `preferred` languages (most preferred first) sees. */
export function resolveLocale(preferred: readonly string[], supported: readonly string[]): string | null;

/** Whether a BCP 47 tag is written right to left. */
export function isRtl(tag: string): boolean;

/**
 * The app's own language choice: one of its `locales` (bake.config.ts), or `null` / `''` to follow the
 * device again. Saved by the host (on the web, in localStorage) and resolved before the device's
 * languages from the next launch on, whose first screen is the one baked for it. The screens of
 * this launch keep their locale. Supported on web, iOS, macOS, Android, and Windows. Windows
 * supports left-to-right locales. Throws a RangeError for a tag outside the app's locales.
 */
export function setLocale(tag: string | null): void;

/** {@link resolveLocale} with the app's saved choice ('' none) first. */
export function resolveWithSaved(
  saved: string,
  preferred: readonly string[],
  supported: readonly string[],
): string | null;
