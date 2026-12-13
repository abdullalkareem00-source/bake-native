import { StyleSheet, View } from "@bake-native/react";

import { ThemedText } from "@/components/themed-text";
import { Spacing } from "@/constants/theme";

export function RunningFooter() {
  return (
    <View className="codex-running-footer" style={styles.runningFooter}>
      <View style={styles.dots}>
        <View className="codex-running-dot-0" style={styles.dot} />
        <View className="codex-running-dot-1" style={styles.dot} />
        <View className="codex-running-dot-2" style={styles.dot} />
      </View>
      <View className="codex-running-label">
        <ThemedText type="code" themeColor="textSecondary">
          Working…
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dot: {
    backgroundColor: "rgba(176, 180, 186, 0.55)",
    borderRadius: 3,
    height: 6,
    width: 6,
  },
  dots: {
    flexDirection: "row",
    gap: 3,
  },
  runningFooter: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.two,
    justifyContent: "center",
    paddingBottom: Spacing.four,
    paddingTop: Spacing.two,
  },
});
