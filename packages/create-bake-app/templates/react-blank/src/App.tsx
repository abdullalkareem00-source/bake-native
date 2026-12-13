import { useState } from 'react';
import { Pressable, Text, View } from '@bake-native/react';

const APP = '__TITLE__';
const row = { flexDirection: 'row' } as const;

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <View className="page">
      <View className="card">
        <Text className="title">{APP}</Text>
        <Text className="sub">Edit src/App.tsx and src/styles.css to get started.</Text>
        <Text className="count">{count}</Text>
        <View className="actions" style={row}>
          <Pressable accessibilityRole="button" className="btn secondary" onPress={() => setCount(0)}>
            <Text className="btn-text secondary-text">Reset</Text>
          </Pressable>
          <Pressable accessibilityRole="button" className="btn primary" onPress={() => setCount((n) => n + 1)}>
            <Text className="btn-text primary-text">Increment</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
