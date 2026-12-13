---
"@bake-native/core": patch
---

Transitions and `@keyframes` animations of `opacity`, `transform` and `background-color` on iOS and macOS show the values Chromium computes: a rotation turns the whole way (a full turn used to stand still), `steps()` jumps, a reversed iteration runs its easing backwards, a keyframe's own easing and a fractional iteration count apply, and colors with alpha interpolate premultiplied. On every host, a transition that is interrupted starts from the value on screen, a reversed one takes the shortened time, and a change no transition covers ends the running one. `getComputedStyle(...).opacity` and `.transform` and `getBoundingClientRect()` return the value in motion, and pointer events (`pointerdown`, `:active`, `:hover`) go to the element where its transform in motion draws it. On iOS a tap does too.
