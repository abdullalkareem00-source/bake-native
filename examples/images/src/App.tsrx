import { useState } from 'octane';

// A grid of 100 network images from the local test server (server.ts) on web, Windows
// and Android. Every <img> has width / height attributes, so the first screen (the baked snapshot)
// reserves its box and nothing moves when the image arrives; `onLoad` / `onError` count them.
// On native the images load through the fetch transport into the shared memory + disk cache:
// a second launch draws them from the cache (cache-test.ts checks that it sends no request).
// The Android emulator reaches the machine's loopback as 10.0.2.2 (cleartext allowed there by
// examples/android's debug network security config). A device over `adb reverse tcp:8788 tcp:8788`
// builds with VITE_IMAGES_SERVER=http://127.0.0.1:8788.
const SERVER = import.meta.env.VITE_IMAGES_SERVER || (import.meta.env.BAKE_TARGET === 'android' ? 'http://10.0.2.2:8788' : 'http://127.0.0.1:8788');
const COUNT = 100;
const IDS = Array.from({ length: COUNT }, (_, i) => i);

export function App() @{
  const [loaded, setLoaded] = useState(0);
  const [failed, setFailed] = useState(0);
  <main class="page">
    <header class="top">
      <h1 class="title">Network images</h1>
      <p class="status">{loaded + ' loaded, ' + failed + ' failed of ' + COUNT}</p>
    </header>
    <div class="grid">
      @for (const i of IDS; key i) {
        <figure class="cell">
          <img class="photo" src={SERVER + '/img/' + i + '.png'} width="160" height="120" alt={'Photo ' + i}
               onLoad={() => setLoaded((n) => n + 1)} onError={() => setFailed((n) => n + 1)} />
          <figcaption class="caption">{'#' + i}</figcaption>
        </figure>
      }
    </div>
  </main>
}
