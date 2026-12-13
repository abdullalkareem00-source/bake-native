import { StyleSheet, Pressable, View } from "@bake-native/react";

import { ThemedText } from "@/components/themed-text";
import { Icon, type AppIconName } from "@/components/ui/icon";
import { Colors } from "@/constants/theme";
import { hapticSelection } from "@/lib/haptics";

export type ChatShellAction = {
  readonly disabled?: boolean;
  readonly expandedIcon?: AppIconName;
  readonly icon: AppIconName;
  readonly label: string;
  readonly onPress: () => void;
};

export function ChatShellHeader({
  leadingAction,
  subtitle,
  title,
  trailingActions,
}: {
  leadingAction: ChatShellAction;
  subtitle: string;
  title: string;
  trailingActions: readonly ChatShellAction[];
}) {
  return (
    <View style={styles.header}>
      <HeaderButton action={leadingAction} />
      <View style={[styles.titleGroup, { pointerEvents: "none" }]}>
        <ThemedText type="smallBold" style={styles.title} numberOfLines={1}>
          {title}
        </ThemedText>
        <ThemedText
          type="code"
          themeColor="textSecondary"
          style={styles.subtitle}
          numberOfLines={1}
        >
          {subtitle}
        </ThemedText>
      </View>
      <View style={styles.headerActions}>
        {trailingActions.map((action) => (
          <HeaderButton key={action.label} action={action} />
        ))}
      </View>
    </View>
  );
}

function HeaderButton({ action }: { action: ChatShellAction }) {
  return (
    <Pressable
      accessibilityLabel={action.label}
      accessibilityRole="button"
      disabled={action.disabled}
      onPress={action.onPress}
      onPressIn={action.disabled ? undefined : hapticSelection}
      style={({ pressed }) => [
        styles.headerButton,
        action.disabled && styles.headerButtonDisabled,
        pressed && styles.pressed,
      ]}
    >
      {action.expandedIcon ? (
        <>
          <View className="codex-compact-only">
            <Icon name={action.icon} size={17} tintColor={Colors.dark.text} />
          </View>
          <View className="codex-expanded-only">
            <Icon name={action.expandedIcon} size={17} tintColor={Colors.dark.text} />
          </View>
        </>
      ) : (
        <Icon name={action.icon} size={17} tintColor={Colors.dark.text} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    paddingBottom: 8,
    paddingHorizontal: 18,
    paddingTop: 6,
    zIndex: 4,
  },
  headerActions: {
    flexDirection: "row",
    flexShrink: 0,
    gap: 10,
    zIndex: 6,
  },
  headerButton: {
    alignItems: "center",
    backgroundColor: "rgba(42, 42, 42, 0.8)",
    borderColor: "rgba(255, 255, 255, 0.08)",
    borderRadius: 18,
    borderWidth: 1,
    height: 36,
    justifyContent: "center",
    position: "relative",
    width: 36,
    zIndex: 7,
  },
  headerButtonDisabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.7,
  },
  subtitle: {
    fontSize: 10,
    lineHeight: 14,
    maxWidth: "100%",
    opacity: 0.84,
    textAlign: "center",
  },
  title: {
    fontSize: 17,
    lineHeight: 22,
    textAlign: "center",
  },
  titleGroup: {
    alignItems: "center",
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
  },
});
