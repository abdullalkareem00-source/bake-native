// expect: (none)
// target: android
// Network images load through the Android host's fetch transport (HttpURLConnection) into the
// core's shared image cache, as on every native target: a static http(s) src builds clean.
export function App() @{
  <img src="https://example.com/photo.png" />
}
