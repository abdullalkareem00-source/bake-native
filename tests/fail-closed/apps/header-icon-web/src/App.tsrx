// expect: header-icon
// target: web
// The web has no SF Symbols either. Names are found through a const and a conditional.
import { useState } from 'octane';
import { Header } from '@bake-native/octane/ui';

export function App() @{
  const [busy, setBusy] = useState(false);
  const right = busy ? { id: 'wait', systemImage: 'hourglass' } : { id: 'go', title: 'Go', systemImage: 'arrow.clockwise' };
  <Header title="Inbox" rightItems={[right]} onItemPress={() => setBusy(!busy)} />
}
