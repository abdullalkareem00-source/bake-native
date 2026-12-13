import { Check } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
import { Pressable, StyleSheet, View } from "@bake-native/react";

import { Text } from "@/components/ui/text";
import { Colors, Fonts, Spacing } from "@/constants/theme";

type AppToastAction = {
  accessibilityLabel: string;
  disabled?: boolean;
  label: string;
  pendingLabel?: string;
  onPress: () => void;
};

type AppToastProps = {
  action?: AppToastAction;
  durationMs?: number;
  message?: string;
  title: string;
  visible: boolean;
  onDismiss: () => void;
};

const defaultToastVisibleMs = 5300;
const toastMinBottom = 84;
const toastIconColor = "rgba(214, 222, 232, 0.72)";

export function AppToast({
  action,
  durationMs = defaultToastVisibleMs,
  message,
  title,
  visible,
  onDismiss,
}: AppToastProps) {
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = undefined;
    }
  }, []);

  useEffect(() => {
    clearHideTimer();
    if (visible && durationMs > 0) {
      hideTimerRef.current = setTimeout(() => {
        onDismissRef.current();
      }, durationMs);
    }
    return clearHideTimer;
  }, [clearHideTimer, durationMs, visible]);

  if (!visible) {
    return null;
  }

  return (
    <View style={[styles.toastHost, { bottom: toastMinBottom }]}>
      <View className="codex-toast-banner" style={styles.toast}>
        <View style={styles.iconShell}>
          <Check color={toastIconColor} size={15} strokeWidth={2.25} />
        </View>
        <View style={styles.copy}>
          <Text style={styles.title}>{title}</Text>
          {message ? (
            <Text numberOfLines={2} style={styles.message}>
              {message}
            </Text>
          ) : null}
        </View>
        {action ? (
          <Pressable
            accessibilityLabel={action.accessibilityLabel}
            accessibilityRole="button"
            disabled={action.disabled}
            onPress={action.onPress}
            style={({ pressed }) => [
              styles.action,
              pressed && !action.disabled && styles.actionPressed,
              action.disabled && styles.actionDisabled,
            ]}
          >
            <Text style={styles.actionText}>
              {action.disabled && action.pendingLabel ? action.pendingLabel : action.label}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  toastHost: {
    left: Spacing.four,
    position: "absolute",
    right: Spacing.four,
    zIndex: 40,
  },
  toast: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: "rgba(31, 34, 34, 0.96)",
    borderColor: "rgba(255, 255, 255, 0.14)",
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    gap: Spacing.two,
    maxWidth: 520,
    minHeight: 52,
    paddingHorizontal: Spacing.three,
    paddingVertical: 9,
    shadowColor: "#000000",
    shadowOffset: { height: 12, width: 0 },
    shadowOpacity: 0.28,
    shadowRadius: 24,
    width: "100%",
  },
  iconShell: {
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.07)",
    borderColor: "rgba(255, 255, 255, 0.1)",
    borderRadius: 999,
    borderWidth: 1,
    height: 28,
    justifyContent: "center",
    width: 28,
  },
  copy: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  title: {
    color: Colors.dark.text,
    fontFamily: Fonts.sansSemiBold,
    fontSize: 14,
    lineHeight: 18,
  },
  message: {
    color: Colors.dark.textSecondary,
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 16,
  },
  action: {
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 999,
    justifyContent: "center",
    minHeight: 32,
    minWidth: 82,
    paddingHorizontal: 12,
  },
  actionPressed: {
    opacity: 0.82,
  },
  actionDisabled: {
    opacity: 0.7,
  },
  actionText: {
    color: Colors.dark.text,
    fontFamily: Fonts.sansSemiBold,
    fontSize: 12,
    lineHeight: 16,
  },
});
