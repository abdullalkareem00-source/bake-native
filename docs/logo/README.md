# BakeNative logo

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="svg/bakenative-logo-dark.svg">
  <img src="svg/bakenative-logo.svg" alt="BakeNative" width="360">
</picture>

The mark is a slice of toast leaning forward: baked, and fast. It is a single
shape in a single color, so the monochrome, favicon and themed Android icons use
the same silhouette. The lettering is Rubik Bold Italic, which shares the mark's
lean and rounded corners. It is stored as vector outlines and can be used without
the font.

## Assets

| Asset | Use |
|---|---|
| `svg/bakenative-logo.svg`, `svg/bakenative-logo-dark.svg` | Mark and wordmark for light and dark backgrounds |
| `svg/bakenative-wordmark.svg`, `svg/bakenative-wordmark-dark.svg` | Wordmark on its own |
| `svg/bakenative-mark.svg`, `svg/bakenative-mark-dark.svg` | Mark on its own |
| `svg/bakenative-mark-mono.svg` | Inline SVG that inherits `currentColor` |
| `png/` | Transparent lockups at 2× and 4×, standalone marks at 256, 512 and 1024 px, and a full-bleed app icon |
| `web/` | SVG and PNG favicons, multi-size ICO, Apple touch icon, installable web icons and manifest |
| `ios/AppIcon.appiconset/` | Opaque 1024 px App Store icon |
| `macos/AppIcon.appiconset/`, `macos/AppIcon.icns` | Xcode asset catalog and bundled macOS icon |
| `android/res/`, `android/play-store-512.png` | Adaptive, monochrome, legacy and store icons |
| `social/` | Open Graph image (1200 × 630) and GitHub social preview (1280 × 640) |

Use the full lockup at 128 px wide or larger. Use the mark for smaller spaces.
The favicon includes a dark tile so it remains legible on browser chrome.

| Color | Light background | Dark background |
|---|---|---|
| Mark | Burnt orange `#C64D21` | Tangerine `#FF8956` |
| Lettering | Ink `#1C1715` | Cream `#FFF2E3` |

Rubik is licensed under the SIL Open Font License 1.1, Copyright 2015 The Rubik
Project Authors (https://github.com/googlefonts/rubik).

## Regenerating the assets

Edit the palette or sizes in [generate.py](generate.py). From the repository
root on macOS, run the following command. It uses the system tools `qlmanage`,
`sips` and `iconutil`.

```sh
python3 docs/logo/generate.py
```

This also copies the production assets to `docs/public/` and the launcher icons
to the iOS and Android brownfield examples.

The mark and lettering outlines are constants in `generate.py`.
[outline.py](outline.py) produces them from the toast contour and the Rubik
Italic variable font. Run it only to change the slant or the lettering. It needs
`fonttools` and `uharfbuzz`. Then paste its output over the constants.

```sh
python3 docs/logo/outline.py 'path/to/Rubik-Italic[wght].ttf'
```
