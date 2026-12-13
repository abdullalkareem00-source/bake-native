// parity5 css-c1-paint: the app's config, so the Android build lets filter: blur() / drop-shadow()
// through (android.minSdk 31: RenderEffect on every API level the app runs on).
export default { targets: ['web', 'ios', 'mac', 'windows', 'android'], android: { minSdk: 31 } };
