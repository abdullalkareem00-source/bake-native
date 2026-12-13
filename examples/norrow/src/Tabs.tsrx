// The app's section switcher, kept in one component so it can be swapped for the system tab bar
// (`TabBar` from @bake-native/octane/ui) without touching the screens: same props, one line in App.tsrx.
//
//   <TabBar tabs={[{ id, label, systemImage }]} selected={id} onSelect={(id) => …} />
//
// Today it is a CSS underline tab bar at the top of the page: its indicator slides (a transform
// transition). `systemImage` (SF Symbol names) is what the native tab bar will show; unused here.

// The indicator's class per tab: whole literal strings (styles.css places .at-browse / .at-orders).
const THUMB = { shop: 'tab-thumb at-shop', browse: 'tab-thumb at-browse', orders: 'tab-thumb at-orders' };

export function TabBar(props) @{
  <nav class="tabs" role="tablist" aria-label="Sections">
    <div class={THUMB[props.selected]}></div>
    @for (const t of props.tabs; key t.id) {
      <div class={t.id === props.selected ? 'tab on' : 'tab'} role="tab" aria-selected={t.id === props.selected ? 'true' : 'false'} onClick={() => props.onSelect(t.id)}>
        {t.label as string}
      </div>
    }
  </nav>
}
