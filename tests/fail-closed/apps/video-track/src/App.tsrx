// expect: element-track
// <track>: text tracks (captions) are not rendered on native targets.
export function App() @{
  <video src="https://example.com/clip.mp4">
    <track kind="captions" src="https://example.com/captions.vtt" />
  </video>
}
