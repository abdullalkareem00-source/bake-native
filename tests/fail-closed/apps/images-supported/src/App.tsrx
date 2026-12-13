// expect: (none)
// Images build on Windows: bundle assets (PNG, SVG, an import, a CSS url()), data: and
// network URLs, sizing attributes, lazy loading and load / error handlers.
import { useState } from 'octane';
import tileUrl from './tile.png';

export function App() @{
  const [state, setState] = useState('loading');
  <main>
    <div class="row">
      <img src="./tile.png" width="16" height="16" alt={state} loading="lazy" onLoad={() => setState('loaded')} onError={() => setState('failed')} />
      <img src="./badge.svg" alt="badge" decoding="async" />
      <img src={tileUrl} alt="imported" />
      <img src="https://example.com/photo.jpg" alt="network" />
      <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='4'/%3E" alt="data" />
    </div>
    <div class="bg"></div>
    <style>
      .row { display: flex; gap: 4px; }
      img { object-fit: cover; object-position: right 2px bottom 2px; }
      .bg { width: 40px; height: 40px; background: #eee url(./tile.png) center / 8px repeat-x; }
    </style>
  </main>
}
