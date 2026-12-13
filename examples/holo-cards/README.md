# Holo Cards

The standalone app opens on a sealed holographic foil pack. Drag across the silver seal from either end
and release it, then pull the exposed card upward. A short pull lets the card slide back
into the sleeve. The card comes out face down. Swipe from one side edge across to the opposite edge to reveal its front.
Drag one finger to tilt the foil, or pinch and twist with two fingers to scale and rotate
the card. Double-tap to restore its size and rotation. The first five-card pack is fixed. **New pack**
draws five different cards weighted by rarity. The binder shows the current pack and tracks
which of the twelve creatures you've collected in this session.

The mint and pink rings track the two contacts. A trail shows the path of each finger,
and a line joins them during a pinch or twist. These visuals are part of the app and
are captured in ordinary screen recordings.

The Refraction Reef set uses original art for all twelve creatures. Helix, Vesper and Tidal use the
original prints in their illustration windows. The back is deep crimson, with a gold hexagonal
star and a faint sheen. The fronts use light card stock with holo foil on rares and an additional
rainbow on secret rares. The art shares the [repository’s Apache-2.0 license](../../LICENSE).
The foil wrapper has a textured crimp, a segmented seal that rolls as it tears, and a
reflective inner lining. The cards separate as they leave the wrapper.

The foil effects take inspiration from [Simon Goellner](https://github.com/simeydotme).
Press any corner to bring it toward you. The original foil texture, diagonal color sweep and tilt-driven glare cover the print. A soft circle of sunlight follows your finger over the foil and fades on release. Two fingers place the light between the contacts. The perspective, foil and gesture handling were made for this example.

## React

`react/` is the same app in React, the Holo Cards row of the Brownfield app's React tab
(`examples/brownfield-catalog.json`). Both renderers share the creature data, pack odds and face styles from `shared/`. React’s
`src/cards` is a copy of Octane’s `src/cards`, since `bake build` copies image assets from
inside the project only. What a signal moves here, a `View` moves there through its ref
(`setTransform`, `setOpacity`) on each animation frame, without a render. The HUD texts re-render only their own text.

```sh
node packages/core/bake.ts build --root examples/holo-cards/react --target ios,android --bake
```

## Build and run

From the repository root, with the workspace dependencies and Hermes artifacts installed,
build the bundles for both phones.

```sh
node packages/core/bake.ts build --root examples/holo-cards --target ios,android --bake
```

For iOS and Android, Holo Cards is included in the Brownfield apps:

```sh
pnpm ios                 # examples/ios-brownfield
pnpm android:brownfield  # examples/android-brownfield
```
