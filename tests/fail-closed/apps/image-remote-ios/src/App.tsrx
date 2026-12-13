// expect: (none)
// target: ios
// iOS (like Windows and macOS) loads http(s) images through the fetch transport (URLSession).
export function App() @{
  <img src="https://example.com/photo.png" />
}
