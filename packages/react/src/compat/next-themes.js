// `next-themes` (0.x) on native targets: ThemeProvider and useTheme without `window`,
// `matchMedia`, `localStorage`, or inline `<script>` / `<style>` injection. Syncs theme classes
// or `data-*` attributes onto `document.documentElement` (`__bakePageHtml`) when wrapped in
// `<ThemeProvider>`, and matches published `next-themes` defaults when called without a provider.
// Browser-only options (`storageKey`, `nonce`, `scriptProps`, `disableTransitionOnChange`) fail closed.
import * as React from 'react';
import { jsx } from 'react/jsx-runtime';

function unsupported(name, reason, instead) {
  throw new Error(
    `next-themes ${name} is not supported on native targets: ${reason}. Instead: ${instead}.`,
  );
}

function validateAttribute(attr) {
  const list = Array.isArray(attr) ? attr : [attr];
  for (const item of list) {
    if (item !== 'class' && !(typeof item === 'string' && item.startsWith('data-'))) {
      unsupported(
        `attribute=${JSON.stringify(item)}`,
        'attribute must be "class" or a "data-*" attribute name',
        'pass attribute="class" or attribute="data-theme"',
      );
    }
  }
  return list;
}

function readSystemTheme() {
  const hostScheme = globalThis.__bakeColorScheme;
  if (hostScheme === 'dark' || hostScheme === 'light') return hostScheme;
  return 'light';
}

const defaultContext = {
  setTheme: () => {},
  themes: [],
  theme: undefined,
  resolvedTheme: undefined,
  systemTheme: undefined,
  forcedTheme: undefined,
};

const ThemeContext = React.createContext(defaultContext);

export function useTheme() {
  return React.useContext(ThemeContext) ?? defaultContext;
}

export function ThemeProvider({
  forcedTheme,
  disableTransitionOnChange = false,
  enableSystem = true,
  enableColorScheme = true,
  storageKey,
  themes = ['light', 'dark'],
  defaultTheme = enableSystem ? 'system' : 'light',
  attribute = 'data-theme',
  value,
  nonce,
  scriptProps,
  children,
}) {
  if (storageKey !== undefined) {
    unsupported(
      'storageKey',
      'localStorage persistence is not available on native targets',
      'persist the selected theme with a native storage module and control it via ThemeProvider',
    );
  }
  if (nonce !== undefined) {
    unsupported('nonce', 'CSP script nonces are browser-only', 'omit nonce on native targets');
  }
  if (scriptProps !== undefined) {
    unsupported('scriptProps', 'blocking inline <script> injection is browser-only', 'omit scriptProps on native targets');
  }
  if (disableTransitionOnChange) {
    unsupported(
      'disableTransitionOnChange',
      'injecting a temporary <style> tag to disable transitions is not supported on native targets',
      'omit disableTransitionOnChange',
    );
  }
  const attributes = validateAttribute(attribute);

  const [theme, setThemeState] = React.useState(defaultTheme);
  const [systemTheme, setSystemTheme] = React.useState(undefined);

  React.useEffect(() => {
    if (!enableSystem) return;
    setSystemTheme(readSystemTheme());
  }, [enableSystem]);

  const setTheme = React.useCallback((next) => {
    setThemeState((prev) => (typeof next === 'function' ? next(prev) : next));
  }, []);

  const active = forcedTheme ?? theme;
  const resolvedTheme = active === 'system' ? (systemTheme ?? readSystemTheme()) : active;

  React.useEffect(() => {
    if (globalThis.__bakeBaking) return;
    const html = globalThis.__bakePageHtml;
    if (!html) return;
    const mapped = value?.[resolvedTheme] ?? resolvedTheme;
    const allValues = themes.map((t) => value?.[t] ?? t);
    for (const attr of attributes) {
      if (attr === 'class') {
        html.classList?.remove?.(...allValues);
        if (mapped) html.classList?.add?.(mapped);
      } else if (mapped) {
        html.setAttribute?.(attr, mapped);
      } else {
        html.removeAttribute?.(attr);
      }
    }
    if (enableColorScheme && html.style && (resolvedTheme === 'light' || resolvedTheme === 'dark')) {
      html.style.colorScheme = resolvedTheme;
    }
  }, [resolvedTheme, enableColorScheme]);

  const allThemes = React.useMemo(
    () => (enableSystem && !themes.includes('system') ? [...themes, 'system'] : themes),
    [enableSystem, themes],
  );

  const ctx = React.useMemo(
    () => ({
      theme,
      setTheme,
      forcedTheme,
      resolvedTheme,
      themes: allThemes,
      systemTheme: enableSystem ? systemTheme : undefined,
    }),
    [theme, setTheme, forcedTheme, resolvedTheme, allThemes, enableSystem, systemTheme],
  );

  return jsx(ThemeContext.Provider, { value: ctx, children });
}
