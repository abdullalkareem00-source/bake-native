import { Pressable, StyleSheet, View } from "@bake-native/react";

import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { Fonts, Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { hapticSelection } from "@/lib/haptics";

const TRACK_WIDTH = 36;
const THUMB_SIZE = 16;
const TRACK_INSET = 2;

export function FastToggle({
  enabled,
  onChange,
}: {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityHint="1.5x speed, more usage"
      accessibilityLabel="Fast"
      accessibilityRole="switch"
      accessibilityState={{ checked: enabled }}
      onPress={() => {
        hapticSelection();
        onChange(!enabled);
      }}
      style={({ pressed }) => [styles.button, pressed ? styles.pressed : null]}
    >
      <Icon
        name="fast"
        size={15}
        strokeWidth={1.9}
        tintColor={enabled ? theme.powerBlue : theme.textSecondary}
      />
      <Text style={[styles.label, { color: enabled ? theme.text : theme.textSecondaryStrong }]}>
        Fast
      </Text>
      <View
        className="codex-fast-track"
        style={[
          styles.track,
          { backgroundColor: enabled ? theme.powerBlue : theme.powerTrack },
        ]}
      >
        <View
          className={enabled ? "codex-fast-thumb-on" : "codex-fast-thumb"}
          style={[styles.thumb, { backgroundColor: theme.text }]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    borderRadius: 12,
    flexDirection: "row",
    gap: Spacing.two,
    height: 44,
    justifyContent: "flex-end",
    paddingLeft: Spacing.two,
  },
  label: {
    fontFamily: Fonts.sansMedium,
    fontSize: 13,
    lineHeight: 18,
  },
  track: {
    borderRadius: 10,
    height: 20,
    justifyContent: "center",
    paddingHorizontal: TRACK_INSET,
    width: TRACK_WIDTH,
  },
  thumb: {
    borderRadius: THUMB_SIZE / 2,
    height: THUMB_SIZE,
    width: THUMB_SIZE,
  },
  pressed: {
    opacity: 0.66,
  },
});
