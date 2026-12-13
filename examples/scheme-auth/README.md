# Launch Screens & Routes (`examples/scheme-auth`)

Demonstrates single-bundle (`app.hbc`) multi-route Frame-0 baking using the TanStack-Router / Zod-style `route(path, { component, defaultParams?, defaultSearch?, bake? })` and `group(name, [...])` DSL:

- **`group('guest', [route('/login', ...)])`**: default group — paints `frames/login.baked` on frame 0 (`viewsCreatedOnAdopt == 0`). Tapping **Sign In** calls `setScreenGroup('auth')`, immediately re-rendering into `/main` and persisting `'auth'` so the next cold launch paints `frames/main.baked` on frame 0 without flashing login.
- **`group('auth', [route('/main', ...)])`**: authenticated group — deep-linking `/main` while in `guest` resolves fail-closed to `notFound` (404) on frame 0 without JS. Tapping **Sign Out** calls `setScreenGroup('guest')`.
- **`route('/thread/$id', { defaultParams, defaultSearch, component })`**: extracts `$id` into `route.params.id` and allowlisted `?tab=...` into `route.search.tab` in Rust before Hermes starts (`frames/thread__param_id.baked`), cleanly separating path params from search params.
- **`route('/photo', { defaultSearch, component })`**: public route binding dynamic `route.search.{title, caption, imageUrl}` into `frames/photo.baked` on frame 0 before Hermes starts.
- **`route('/live', { bake: false, component })`**: omits `frames/live.baked` (`"baked": false` in `manifest.json`) so native hosts boot Hermes directly.
- **`notFound`**: terminal 404 component baked as `frames/__notFound.baked`.

## Build & Verify

```sh
pnpm --filter @bake-native/example-scheme-auth build:web
node packages/core/dist/bake.js build --root examples/scheme-auth --target windows --bake
```
