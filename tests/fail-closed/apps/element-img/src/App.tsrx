// expect: (none)
// target: android
// <img> builds on every target (it was element-target on iOS, macOS and Android).
export function App() @{
  <img src="./photo.png" />
}
