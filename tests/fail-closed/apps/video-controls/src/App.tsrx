// expect: attribute-controls
// <video controls>: native targets draw no media controls (each platform player has its own and
// none matches Chromium's), so the attribute fails closed instead of drawing a different UI.
export function App() @{
  <video src="https://example.com/clip.mp4" controls />
}
