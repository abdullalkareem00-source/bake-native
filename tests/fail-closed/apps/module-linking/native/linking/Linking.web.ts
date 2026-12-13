// Linking on the web: http(s) URLs open in a new tab (window.open); other schemes (mailto:, tel:,
// custom) go through location so the browser hands them to their app. The page's URL is the
// initial URL. Spec: Linking.native.ts.
import { registerWebModule } from '@bake-native/core';
import type { Linking } from './Linking.native';

function failure(code: string, message: string, cause?: unknown) {
  return Object.assign(new Error(message, cause === undefined ? undefined : { cause }), { code });
}

const BLOCKED = /^(javascript|data|blob|about):$/;

function parse(where: string, url: string): URL {
  let parsed: URL | null = null;
  try { parsed = new URL(url); } catch {}
  if (!parsed) throw failure('E_ARGUMENT', `${where}: "${url}" is not an absolute URL`);
  if (BLOCKED.test(parsed.protocol)) throw failure('E_ARGUMENT', `${where}: ${parsed.protocol} URLs cannot be opened`);
  return parsed;
}

const initial = globalThis.location?.href ?? null;

const web: Linking = {
  async openURL(url) {
    const parsed = parse('Linking.openURL', url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      const opened = globalThis.open?.(parsed.href, '_blank');
      if (!opened) throw failure('E_PERMISSION', 'Linking.openURL: the browser blocked the new tab (call openURL from a click or key handler)');
      try { opened.opener = null; } catch {}
      return;
    }
    globalThis.location.href = parsed.href;
  },
  async canOpenURL(url) {
    try { parse('Linking.canOpenURL', url); } catch { return false; }
    return typeof globalThis.open === 'function' || !!globalThis.location;
  },
  async getInitialURL() {
    return initial;
  },
  getInitialURLSync() {
    return initial;
  },
};

registerWebModule('Linking', web);
