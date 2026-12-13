import { useState } from 'octane';
import { Header, TabBar } from '@bake-native/octane/ui';

// Three CSS pages under the platform's tab bar (@bake-native/octane/ui TabBar): UITabBarController on
// iOS, a toolbar tab group on macOS, a Material navigation bar on Android, and the same CSS bar on
// the web and Windows. The selected tab is app state; the header shows its title.

const APP = '__TITLE__';

const TITLES: Record<string, string> = { home: 'Home', inbox: 'Inbox', settings: 'Settings' };

const TASKS = [
  { id: 'read', title: 'Read src/App.tsrx', detail: 'This screen, its tabs and their pages' },
  { id: 'style', title: 'Change src/styles.css', detail: 'One stylesheet for every target' },
  { id: 'build', title: 'Build the app', detail: 'Use the build command for your target in README.md' },
];

const MESSAGES = [
  { id: 1, from: 'Ada', subject: 'Welcome aboard' },
  { id: 2, from: 'Grace', subject: 'Notes from the design review' },
  { id: 3, from: 'Linus', subject: 'Your build finished' },
  { id: 4, from: 'Margaret', subject: 'Launch checklist' },
];

export function App() @{
  const [tab, setTab] = useState('home');
  const [done, setDone] = useState<string[]>([]);
  const [read, setRead] = useState<number[]>([]);
  const [compact, setCompact] = useState(false);
  const unread = MESSAGES.length - read.length;
  const tabs = [
    { id: 'home', title: 'Home', icon: 'home' },
    { id: 'inbox', title: 'Inbox', icon: 'inbox', badge: unread > 0 ? unread : undefined },
    { id: 'settings', title: 'Settings', icon: 'settings' },
  ];
  const toggleTask = (id: string) => setDone(done.includes(id) ? done.filter((d) => d !== id) : [...done, id]);
  const markRead = (id: number) => setRead(read.includes(id) ? read : [...read, id]);

  <>
    <Header title={TITLES[tab]} largeTitle />
    <div class={compact ? 'page compact' : 'page'}>
      @if (tab === 'home') {
        <>
          <div class="card">
            <div class="name">{'Welcome to ' + APP}</div>
            <div class="sub">{done.length + ' of ' + TASKS.length + ' done'}</div>
          </div>
          @for (const task of TASKS; key task.id) {
            <div class={done.includes(task.id) ? 'row done' : 'row'} onClick={() => toggleTask(task.id)}>
              <div class="check">{done.includes(task.id) ? '✓' : ''}</div>
              <div>
                <div class="name">{task.title}</div>
                <div class="sub">{task.detail}</div>
              </div>
            </div>
          }
        </>
      } @else if (tab === 'inbox') {
        <>
          <div class="actions">
            <button onClick={() => setRead(MESSAGES.map((m) => m.id))}>Mark all read</button>
            <button onClick={() => setRead([])}>Reset</button>
          </div>
          @for (const m of MESSAGES; key m.id) {
            <div class={read.includes(m.id) ? 'row' : 'row unread'} onClick={() => markRead(m.id)}>
              <div class="avatar">{m.from[0]}</div>
              <div>
                <div class="name">{m.from}</div>
                <div class="sub">{m.subject}</div>
              </div>
            </div>
          }
        </>
      } @else {
        <>
          <div class="row" onClick={() => setCompact(!compact)}>
            <div class="name grow">Compact rows</div>
            <div class={compact ? 'switch on' : 'switch'}>
              <div class="knob"></div>
            </div>
          </div>
          <div class="card">
            <div class="avatar big">{APP[0]}</div>
            <div class="name">{APP}</div>
            <div class="sub">{unread + ' unread, ' + done.length + ' tasks done'}</div>
          </div>
        </>
      }
    </div>
    <TabBar tabs={tabs} selected={tab} tintColor="#0f766e" onSelect={(id: string) => setTab(id)} />
  </>
}
