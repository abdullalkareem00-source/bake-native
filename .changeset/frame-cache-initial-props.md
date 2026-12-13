---
"@bake-native/core": patch
---

On iOS, the on-device first-screen cache now keys a screen by the root component's initial props (`BakeNativeView(props:)`) as well as by its bundle. Before, a host that opened one bundle as several screens with different props showed the first screen cached for other props. A screen without props keeps the bundle's key, which a prewarm looks up. Props that are not JSON are not cached.
