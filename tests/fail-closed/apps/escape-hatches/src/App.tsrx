// expect: (none)
const WEB = import.meta.env.BAKE_TARGET === 'web';

export function App() @{
  const web = import.meta.env.BAKE_TARGET === 'web';
  if (web) document.title = 'web only';
  const hasFetch = typeof fetch !== 'undefined';
  const nav = globalThis.navigator ? 'nav' : 'none';
  <>
  <main class="m">
    @if (WEB) {
      <>
        <img src="web.png" />
        <a href="https://example.com">Docs</a>
      </>
    } @else {
      <p>{'native ' + hasFetch + nav}</p>
    }
    <div title="kept for the web build">Tip</div> // bake-allow attribute-title
    // bake-allow event-onPointer
    <div onPointerMove={() => {}}>Drag</div>
  </main>
  <style>
    .m { display: flex; flex-direction: column; }
    @supports not (-bake-native: true) {
      .m:hover { position: sticky; z-index: 2; box-shadow: 0 1px black; }
    }
  </style>
  </>
}
