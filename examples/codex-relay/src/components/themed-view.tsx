import { View, type ViewProps } from "@bake-native/react";

import { ThemeColor } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";

export type ThemedViewProps = ViewProps & {
  type?: ThemeColor;
};

export function ThemedView({
  accessibilityHint,
  accessibilityLabel,
  accessibilityRole,
  accessibilityState,
  accessible,
  children,
  className,
  nativeID,
  onLayout,
  style,
  testID,
  type,
}: ThemedViewProps) {
  const theme = useTheme();

  return (
    <View
      accessibilityHint={accessibilityHint}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityRole}
      accessibilityState={
        accessibilityState
          ? {
              busy: accessibilityState.busy,
              checked: accessibilityState.checked,
              disabled: accessibilityState.disabled,
              expanded: accessibilityState.expanded,
              selected: accessibilityState.selected,
            }
          : undefined
      }
      accessible={accessible}
      className={className}
      nativeID={nativeID}
      onLayout={onLayout}
      style={[{ backgroundColor: theme[type ?? "background"] }, style]}
      testID={testID}
    >
      {children}
    </View>
  );
}
