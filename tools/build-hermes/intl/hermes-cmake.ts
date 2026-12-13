#!/usr/bin/env node
// node tools/build-hermes/intl/hermes-cmake.ts <hermes source>
//
// Lets the pinned Hermes build BakeNative's Intl backend (docs/design/hermes-intl.md): adds a
// branch to lib/Platform/Intl/CMakeLists.txt that builds `hermesPlatformIntl` from
// HERMES_INTL_BACKEND_SOURCES (PlatformIntlBake.cpp, and bake_intl_windows.cpp on Windows) when
// neither upstream backend applies (Android without fbjni, Windows). Upstream's own branches
// (Apple's Foundation backend) are unchanged, and nothing else in the checkout is touched: no
// VM, compiler or bytecode source. Idempotent; keeps the file's line endings.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const src = process.argv[2];
if (!src) {
  console.error('usage: hermes-cmake.ts <hermes source>');
  process.exit(2);
}
const file = join(src, 'lib/Platform/Intl/CMakeLists.txt');
const text = readFileSync(file, 'utf8');
if (text.includes('HERMES_INTL_BACKEND_SOURCES')) process.exit(0);
const eol = text.includes('\r\n') ? '\r\n' : '\n';
const anchor = /^  else\(\)\r?\n    # The ICU-backed implementation was deleted/m;
const at = text.search(anchor);
if (at < 0) {
  console.error(`hermes-cmake.ts: ${file} has changed upstream; update the Intl backend branch`);
  process.exit(1);
}
const branch = [
  '  elseif(HERMES_INTL_BACKEND_SOURCES)',
  "    # BakeNative (tools/build-hermes/intl): upstream's ECMA-402 steps over a provider of ICU",
  '    # calls (android.icu on Android, icu.dll on Windows).',
  '    add_hermes_library(hermesPlatformIntl ${HERMES_INTL_BACKEND_SOURCES}',
  '        LINK_OBJLIBS hermesPublic',
  '    )',
  '    target_include_directories(hermesPlatformIntl_obj PRIVATE ${HERMES_INTL_BACKEND_INCLUDE})',
  '',
].join(eol);
writeFileSync(file, text.slice(0, at) + branch + text.slice(at));
console.log(`==> ${file}: BakeNative Intl backend branch`);
