import { useState } from 'react';
import { Pressable, Text, View } from '@bake-native/react';
import { Header, TabBar, type Tab } from '@bake-native/react/ui';

const APP = '__TITLE__';
const tabs: Tab[] = [
  { id: 'home', title: 'Home', icon: 'home' },
  { id: 'inbox', title: 'Inbox', icon: 'inbox' },
  { id: 'settings', title: 'Settings', icon: 'settings' },
];
const tasks = ['Read src/App.tsx', 'Change src/styles.css', 'Use the build command for your target in README.md'];
// A View lays out its children in a column, like React Native's, and a className does not change
// that: the direction goes in its style. The rest of a row (padding, background) is in .row.
const row = { flexDirection: 'row' } as const;

export default function App() {
  const [tab, setTab] = useState('home');
  const [done, setDone] = useState<string[]>([]);
  const [unread, setUnread] = useState(true);
  const title = tabs.find((item) => item.id === tab)?.title ?? 'Home';

  return (
    <>
      <Header title={title} largeTitle />
      <View className="page">
        {tab === 'home' && (
          <>
            <View className="card">
              <Text className="name">Welcome to {APP}</Text>
              <Text className="sub">
                {done.length} of {tasks.length} done
              </Text>
            </View>
            {tasks.map((task) => (
              <Pressable
                key={task}
                onPress={() =>
                  setDone((items) => (items.includes(task) ? items.filter((item) => item !== task) : [...items, task]))
                }
              >
                <View className="row" style={row}>
                  <Text>
                    {done.includes(task) ? '✓ ' : ''}
                    {task}
                  </Text>
                </View>
              </Pressable>
            ))}
          </>
        )}
        {tab === 'inbox' && (
          <Pressable onPress={() => setUnread(false)}>
            <View className="row" style={row}>
              <View className="grow">
                <Text className="name">Welcome aboard</Text>
                <Text className="sub">{unread ? 'Tap to mark as read' : 'Read'}</Text>
              </View>
            </View>
          </Pressable>
        )}
        {tab === 'settings' && (
          <View className="card">
            <Text className="name">{APP}</Text>
            <Text className="sub">{unread ? '1 unread' : 'Inbox up to date'}</Text>
          </View>
        )}
      </View>
      <TabBar tabs={tabs} selected={tab} tintColor="#0f766e" onSelect={setTab} />
    </>
  );
}
