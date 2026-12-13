// expect: (none)
// target: android
// filter: blur() / drop-shadow() with android.minSdk 31 (bake.config.ts): the host draws them
// with RenderEffect on every API level the app runs on.

export function App() @{
  <main>
    <div class="hero">Hero</div>
    <div style={{ filter: 'drop-shadow(0 1px 2px red)' }}>Badge</div>
    <style>
      .hero { filter: brightness(1.1) blur(2px); }
    </style>
  </main>
}
