// The test page: the registry modules' web implementations (registry/modules/<name>/*.web.ts, what
// `bake add` copies and the web build loads), bundled by plain Vite (no BAKE_TARGET define),
// reached through native.<Module> as an app calls them, exposed for the test.
import '../../../registry/modules/clipboard/Clipboard.web.ts';
import '../../../registry/modules/linking/Linking.web.ts';
import '../../../registry/modules/share/Share.web.ts';
// Their spec glue: calls check their arguments as the hosts do (node tools/native-specs.ts).
import './generated/ClipboardSpec.js';
import './generated/LinkingSpec.js';
import './generated/ShareSpec.js';
import { NativeModuleRegistry } from '@bake-native/core';

const Clipboard = NativeModuleRegistry.getEnforcing('Clipboard');
const Linking = NativeModuleRegistry.getEnforcing('Linking');
const Share = NativeModuleRegistry.getEnforcing('Share');

// Runs `fn` and records { ok, value } or { ok: false, code, message } (errors keep their code).
const settle = (fn) =>
  Promise.resolve()
    .then(fn)
    .then(
      (value) => (value === undefined ? { ok: true } : { ok: true, value }),
      (e) => ({ ok: false, code: e?.code ?? null, message: String(e?.message ?? e) }),
    );

globalThis.mods = { Clipboard, Linking, Share, settle };

// A button whose click (a user gesture) runs globalThis.onTap and stores the settled result.
const button = document.createElement('button');
button.id = 'tap';
button.textContent = 'tap';
button.addEventListener('click', () => {
  globalThis.tapResult = settle(() => globalThis.onTap());
});
document.body.appendChild(button);
