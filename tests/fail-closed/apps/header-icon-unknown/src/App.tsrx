// expect: header-icon
// target: windows
// Windows has no SF Symbols; a Header item icon outside header-icons.json fails.
import { Header } from '@bake-native/octane/ui';

export function App() @{
  <Header title="Inbox" rightItems={[{ id: 'magic', systemImage: 'sparkles' }, { id: 'add', systemImage: 'plus' }]} />
}
