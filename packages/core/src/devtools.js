// @bake-native/octane/devtools: what an app shows `bake inspect`. Import it in the app; it costs
// nothing until something asks.
//
//   exposeState(name, get)   `bake inspect state [name...]` returns { name: get() } (JSON values);
//                            returns a function that removes it
//   onLocaleChange(fn)       `bake inspect prefer --locale ko-KR` calls fn('ko-KR') (null: back to
//                            the system locale); returns a function that unsubscribes
//   currentLocale()          the locale in effect (the override, else the launch locale)
//
// Native: the core calls `__bakeInspectState(names)` / `__bakePreferLocale(locale)` on the JS
// thread (debug cores only: a release core has no inspect transport and never calls them). Web:
// the same globals on `window`, for e2e fixtures (`browser.evaluate`). No other runtime cost.

const g = globalThis;
let states = null;
let localeListeners = null;
let override = null;
let installed = false;

function getStates() {
  return (states ??= g.__bakeStates ??= new Map());
}

function getLocaleListeners() {
  return (localeListeners ??= g.__bakeLocaleListeners ??= new Set());
}

function launchLocale() {
  return g.__bakeLocale ?? g.navigator?.language ?? null;
}

/** Installs the global inspect hooks on `globalThis` once (idempotent). */
export function installDevtools() {
  if (installed) return;
  installed = true;
  const s = getStates();
  const listeners = getLocaleListeners();
  g.__bakeInspectState = (names) => {
    try {
      const keys = names ?? [...s.keys()];
      const out = {};
      for (const key of keys) {
        const get = s.get(key);
        if (!get)
          return JSON.stringify({
            error: `no state named ${key} (exposed: ${[...s.keys()].join(', ') || 'none'})`,
          });
        out[key] = snapshot(get());
      }
      return JSON.stringify({ state: out });
    } catch (e) {
      return JSON.stringify({ error: `reading state failed: ${e && e.message ? e.message : String(e)}` });
    }
  };

  g.__bakePreferLocale = (locale) => {
    override = locale ?? null;
    const effective = currentLocale();
    g.__bakeLocale = effective;
    const nav = g.navigator;
    if (nav && typeof nav === 'object' && effective) {
      try {
        Object.defineProperty(nav, 'language', { value: effective, configurable: true });
        Object.defineProperty(nav, 'languages', { value: [effective], configurable: true });
      } catch (e) {}
    }
    for (const fn of [...listeners]) fn(effective);
    return true;
  };
}

/** Exposes `get()` as state `name` to `bake inspect state`. */
export function exposeState(name, get) {
  if (typeof name !== 'string' || !/^[\w.$-]+$/.test(name))
    throw new TypeError(`exposeState: not a state name: ${String(name)}`);
  if (typeof get !== 'function') throw new TypeError('exposeState: get must be a function');
  installDevtools();
  const s = getStates();
  s.set(name, get);
  return () => {
    if (s.get(name) === get) s.delete(name);
  };
}

/** `fn(locale)` when `bake inspect prefer --locale` changes it. */
export function onLocaleChange(fn) {
  installDevtools();
  const listeners = getLocaleListeners();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function currentLocale() {
  return override ?? launchLocale();
}

function snapshot(value) {
  // JSON values only: what crosses the inspect transport. Functions / cycles are refused.
  return JSON.parse(JSON.stringify(value === undefined ? null : value));
}
