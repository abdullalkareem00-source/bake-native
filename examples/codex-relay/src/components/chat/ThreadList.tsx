import type { ThreadSummary } from "codex-relay/api-schema";
import { memo, useCallback } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "@bake-native/react";

import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";

const THREAD_ITEM_WIDTH = 190;

export function ThreadList({
  activeThreadId,
  onSelectThread,
  threads,
}: {
  activeThreadId?: string;
  onSelectThread: (threadId: string) => void;
  threads: ThreadSummary[];
}) {
  return (
    <View style={styles.container}>
      <ScrollView horizontal contentContainerStyle={styles.content}>
        {threads.map((thread) => (
          <ThreadListItem
            key={thread.id}
            activeThreadId={activeThreadId}
            onSelectThread={onSelectThread}
            thread={thread}
          />
        ))}
      </ScrollView>
    </View>
  );
}

const ThreadListItem = memo(function ThreadListItem({
  activeThreadId,
  onSelectThread,
  thread,
}: {
  activeThreadId?: string;
  onSelectThread: (threadId: string) => void;
  thread: ThreadSummary;
}) {
  const selected = thread.id === activeThreadId;
  const handlePress = useCallback(() => onSelectThread(thread.id), [onSelectThread, thread.id]);

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.item,
        selected && styles.itemSelected,
        pressed && styles.pressed,
      ]}
    >
      <ThemedText type="smallBold" numberOfLines={1}>
        {thread.title}
      </ThemedText>
      <ThemedText type="code" themeColor="textSecondary" numberOfLines={1}>
        {thread.state} · {thread.messageCount} messages
      </ThemedText>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  container: {
    minHeight: 70,
  },
  content: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  item: {
    borderColor: "rgba(132, 145, 165, 0.18)",
    borderRadius: 8,
    borderWidth: 1,
    gap: Spacing.one,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    flexShrink: 0,
    width: THREAD_ITEM_WIDTH,
  },
  itemSelected: {
    backgroundColor: "rgba(95, 167, 255, 0.16)",
    borderColor: "rgba(95, 167, 255, 0.42)",
  },
  pressed: {
    opacity: 0.72,
  },
});
