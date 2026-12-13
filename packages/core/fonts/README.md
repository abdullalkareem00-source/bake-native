# Bundled fonts

Choose the faces the app uses in its `bake.config.ts`.

```ts
import { defineConfig } from 'bake-native';

export default defineConfig({
  fonts: [
    'geist',
    'geist-mono',
    { family: 'Brand', src: './assets/Brand.ttf', weight: [100, 900] },
  ],
});
```

Use `font-family: "Geist"`, `"Geist Mono"` or `"Brand"` in app CSS.
Each preset supplies one variable face with weights 100–900. Select `geist-italic`
or `geist-mono-italic` for the corresponding italic face. The build packages the selected files
and native hosts register them before the first frame.

## Source and license

Geist and Geist Mono by Vercel and the Geist Project Authors, version 1.9.2
(https://github.com/vercel/geist-font, release `v1.9.2`, the `variable/*[wght].ttf` files,
renamed and otherwise unmodified). Licensed under the SIL Open Font License, Version 1.1:
[OFL.txt](./OFL.txt).
