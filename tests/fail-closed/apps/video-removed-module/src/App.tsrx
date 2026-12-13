// expect: view-video-removed
// The former Video native view (@bake-native/octane/video): the import names the built-in <video>.
import { Video } from '@bake-native/octane/video';

export function App() @{
  <Video source="https://example.com/clip.mp4" paused={false} />
}
