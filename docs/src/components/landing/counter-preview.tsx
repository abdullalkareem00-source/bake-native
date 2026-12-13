'use client';

import { View, Text, Pressable } from '@bake-native/react';
import { useState } from 'react';

export function Counter() {
  const [count, setCount] = useState(0);

  return (
    <View className="lp-live-counter">
      <div role="status">
        <Text>{`Count: ${count}`}</Text>
      </div>
      <Pressable onPress={() => setCount(count + 1)}>
        <Text>Increment</Text>
      </Pressable>
    </View>
  );
}
