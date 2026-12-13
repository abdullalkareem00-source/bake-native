// @bake-native/octane/devtools: what an app shows `bake inspect`. See devtools.js.

/** JSON values only: what crosses the inspect transport. */
export type InspectJson = null | boolean | number | string | InspectJson[] | { [key: string]: InspectJson };

/** `bake inspect state [name...]` returns `{ [name]: get() }`. Returns a function that removes it. */
export function exposeState(name: string, get: () => unknown): () => void;

/** Called with the new locale when `bake inspect prefer --locale` changes it (null: the launch locale). */
export function onLocaleChange(fn: (locale: string | null) => void): () => void;

/** The locale in effect: the `prefer` override, else the launch locale. */
export function currentLocale(): string | null;

/** Installs the global inspect hooks on `globalThis` once (idempotent). */
export function installDevtools(): void;
