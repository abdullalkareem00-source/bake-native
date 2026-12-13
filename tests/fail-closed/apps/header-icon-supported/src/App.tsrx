// expect: (none)
// target: android
// Names from header-icons.json build on targets without SF Symbols; so does a computed
// name (not known at build time) and an unknown one an bake-allow comment allows.
import { Header } from '@bake-native/octane/ui';

export function App(props) @{
  const left = [{ id: 'back', systemImage: 'chevron.left' }];
  <Header title="Inbox" leftItems={left}
    rightItems={[
      { id: 'star', systemImage: props.starred ? 'star.fill' : 'star' },
      { id: 'more', systemImage: props.icon },
      // bake-allow header-icon
      { id: 'magic', title: 'Magic', systemImage: 'sparkles' },
    ]} />
}
