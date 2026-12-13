// expect: css-effects-host
// target: android
// filter: blur() / drop-shadow() with android.minSdk 29 (bake.config.ts): RenderEffect is API 31.

export function App() @{
  <main>
    <div class="hero">Hero</div>
    <div style={{ filter: 'drop-shadow(0 1px 2px red)' }}>Badge</div>
    <style>
      .hero { filter: brightness(1.1) blur(2px); }
    </style>
  </main>
}
