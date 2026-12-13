---
"@bake-native/react": minor
---

React on native targets: `@bake-native/react` stands in for Radix Tabs. A tab is selected by a mouse's primary-button `pointerdown` and by a touch or pen press (native targets deliver no `mousedown`, which the published trigger listens for), so shadcn/ui's Tabs build with the tabs on the first screen and a press on a tab selects it. `onMouseDown` on a `TabsTrigger` throws on native targets instead of being dropped, and a panel that is selected when the tabs mount and runs an animation throws (the published panel stops it with an inline `animation-duration` native targets do not take).
