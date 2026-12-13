// The React version of ../src/Tabs.tsrx: the app's section switcher, a CSS underline tab bar at
// the top of the page whose indicator slides (a transform transition). Same props as the system
// `TabBar` from @bake-native/react/ui, so it can be swapped for it in one line of App.tsx.

// The indicator's class per tab: whole literal strings (styles.css places .at-browse / .at-orders).
const THUMB: Record<string, string> = {
  shop: 'tab-thumb at-shop',
  browse: 'tab-thumb at-browse',
  orders: 'tab-thumb at-orders',
};

export type Tab = { id: string; label: string; title: string; systemImage: string };

export function TabBar({
  tabs,
  selected,
  onSelect,
}: {
  tabs: Tab[];
  selected: string;
  onSelect: (id: string) => void;
}) {
  return (
    <nav className="tabs" role="tablist" aria-label="Sections">
      <div className={THUMB[selected]}></div>
      {tabs.map((t) => (
        <div
          key={t.id}
          className={t.id === selected ? 'tab on' : 'tab'}
          role="tab"
          aria-selected={t.id === selected ? 'true' : 'false'}
          onClick={() => onSelect(t.id)}
        >
          {t.label}
        </div>
      ))}
    </nav>
  );
}
