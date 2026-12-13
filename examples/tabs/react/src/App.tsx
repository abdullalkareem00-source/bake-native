import { useState } from 'react';
import { Header, TabBar } from '@bake-native/react/ui';
import '../../src/styles.css';

// The React version of examples/tabs (src/App.tsrx), on the same stylesheet: three CSS pages
// under the platform tab bar (the CSS bar leaves a spacer where it is rendered, so it comes after
// the page). Each tab keeps its scroll position; the inbox badge counts down as you read.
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

export default function App() {
  const [tab, setTab] = useState('home');
  const [unread, setUnread] = useState(3);

  return (
    <>
      <Header title={tab === 'home' ? 'Today' : tab === 'inbox' ? 'Inbox' : 'Profile'} largeTitle />
      {tab === 'home' ? (
        FEED.map((f) => (
          <div className="row" key={f.id}>
            <div className="dot" style={{ background: f.color }}></div>
            <div className="name">{f.title}</div>
          </div>
        ))
      ) : tab === 'inbox' ? (
        <>
          <div className="mode">
            <button onClick={() => setUnread(Math.max(0, unread - 1))}>Mark one read</button>
            <button onClick={() => setUnread(3)}>Reset</button>
          </div>
          {MAIL.map((m) => (
            <div className="row" key={m.id}>
              <div className="avatar">{m.from[0]}</div>
              <div>
                <div className="name">{m.from}</div>
                <div className="sub">{m.subject}</div>
              </div>
            </div>
          ))}
        </>
      ) : (
        <div className="card">
          <div className="avatar big">O</div>
          <div className="name">BakeNative</div>
          <div className="sub">{unread + ' unread in your inbox'}</div>
        </div>
      )}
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
  );
}
