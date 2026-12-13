// Parity fixture (tests/parity/parity.library-css.json): the same first screen in Chromium and
// in the Rust core's painter. Each block is one CSS feature UI libraries emit.
export function App() @{
  <>
    <style>
      .page { display: flex; flex-direction: column; gap: 20px; padding: 16px; font-family: system-ui; }
      .row { display: flex; gap: 28px; align-items: center; padding: 12px 20px; }
      .box { width: 56px; height: 56px; border-radius: 8px; background: #6366f1; }
      /* CSS Transforms 2: translate, then rotate, then scale, then transform, about the center. */
      .rot { rotate: 30deg; }
      .sc { scale: 1.25 0.75; background: #f43f5e; }
      .tr { translate: 10px 20%; background: #22c55e; }
      .all { translate: 12px 0; rotate: 45deg; scale: 0.8; transform: translateX(10px); background: #0ea5e9; }
      .zrot { rotate: z -20deg; scale: 120%; background: #f59e0b; }
      .tw { --tw-translate-x: calc(1 / 4 * 100%); --tw-translate-y: 2px; translate: var(--tw-translate-x) var(--tw-translate-y); --tw-scale-x: 90%; --tw-scale-y: 90%; scale: var(--tw-scale-x) var(--tw-scale-y); background: #8b5cf6; }
      .chev { rotate: 180deg; width: 40px; height: 20px; background: linear-gradient(90deg, #0f172a, #94a3b8); }
      /* CSS nesting (Tailwind v4 without its optimizer, hand-written CSS): nested @media and-ed
         with the enclosing ones, nested style rules with & and relative selectors. */
      .nest {
        display: flex; gap: 8px; padding: 8px; width: 160px; background: #e11d48;
        @media (min-width: 600px) {
          background: #2563eb;
          @media (prefers-color-scheme: dark) { background: #16a34a; }
        }
        & > .inner { width: 24px; height: 24px; background: #ffffff; }
        .inner + & { margin-top: 99px; }
        > .inner:last-child { background: #0f172a; border-radius: 12px; }
        @supports not (-bake-native: true) { border-radius: 0; }
      }
    </style>
    <main class="page">
      <div class="row">
        <div class="box rot"></div>
        <div class="box sc"></div>
        <div class="box tr"></div>
        <div class="box all"></div>
        <div class="box zrot"></div>
        <div class="box tw"></div>
        <div class="chev"></div>
      </div>
      <div class="nest">
        <div class="inner"></div>
        <div class="inner"></div>
      </div>
    </main>
  </>
}
