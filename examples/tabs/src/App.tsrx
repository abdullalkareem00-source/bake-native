import { useState } from 'octane';
import { Header, TabBar } from '@bake-native/octane/ui';

// Three CSS pages under a native tab bar (UITabBarController on iOS, a toolbar tab group on
// macOS, a Material navigation bar on Android, a fixed CSS bar on the web and Windows; the CSS bar
// leaves a spacer where it is rendered, so it comes after the page). Each tab keeps its scroll
// position; the inbox badge counts down as you read.
const FEED = Array.from({ length: 30 }, (_, i) => ({
  id: i,
  title: ['Morning run', 'Team sync', 'Lunch', 'Code review', 'Gym', 'Reading'][i % 6] + ' · ' + (i + 1),
  color: ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899'][i % 6],
}));
const MAIL = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  from: ['Ada', 'Grace', 'Linus', 'Margaret', 'Dennis', 'Barbara'][i % 6],
  subject: ['Lunch?', 'Release notes', 'Your order shipped', 'Re: design review', 'Weekly digest', 'Invoice'][i % 6],
}));

export function App() @{
  const [tab, setTab] = useState('home');
  const [unread, setUnread] = useState(3);

  <>
    <Header title={tab === 'home' ? 'Today' : tab === 'inbox' ? 'Inbox' : 'Profile'} largeTitle />
    @if (tab === 'home') {
      @for (const f of FEED; key f.id) {
        <div class="row">
          <div class="dot" style={{ background: f.color }}></div>
          <div class="name">{f.title}</div>
        </div>
      }
    } @else if (tab === 'inbox') {
      <>
      <div class="mode">
        <button onClick={() => setUnread(Math.max(0, unread - 1))}>Mark one read</button>
        <button onClick={() => setUnread(3)}>Reset</button>
      </div>
      @for (const m of MAIL; key m.id) {
        <div class="row">
          <div class="avatar">{m.from[0]}</div>
          <div>
            <div class="name">{m.from}</div>
            <div class="sub">{m.subject}</div>
          </div>
        </div>
      }
      </>
    } @else {
      <div class="card">
        <div class="avatar big">O</div>
        <div class="name">BakeNative</div>
        <div class="sub">{unread + ' unread in your inbox'}</div>
      </div>
    }
    <TabBar
      tabs={[
        { id: 'home', title: 'Today', icon: 'home' },
        { id: 'inbox', title: 'Inbox', icon: 'inbox', badge: unread > 0 ? unread : undefined },
        { id: 'profile', title: 'Profile', icon: 'person' },
      ]}
      selected={tab}
      tintColor="#0f766e"
      onSelect={(id) => setTab(id)}
    />
  </>
}
