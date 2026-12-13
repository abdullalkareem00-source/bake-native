import { TextClassContext } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { Pressable, StyleSheet, type PressableProps } from "@bake-native/react";
import { cva, type VariantProps } from "class-variance-authority";

const buttonVariants = cva(
  "shrink-0 flex-row items-center justify-center gap-2 rounded-md",
  {
    variants: {
      variant: {
        default: "bg-primary",
        destructive: "bg-destructive",
        outline: "border border-border bg-background",
        secondary: "bg-secondary",
        ghost: "",
        link: "",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 gap-1.5 rounded-md px-3",
        lg: "h-11 rounded-md px-6",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

const buttonTextVariants = cva("text-sm font-medium text-foreground", {
  variants: {
    variant: {
      default: "text-primary-foreground",
      destructive: "text-white",
      outline: "text-foreground",
      secondary: "text-secondary-foreground",
      ghost: "text-foreground",
      link: "text-primary",
    },
    size: {
      default: "",
      sm: "",
      lg: "",
      icon: "",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
  },
});

type ButtonProps = PressableProps & VariantProps<typeof buttonVariants>;

function Button({
  accessibilityHint,
  accessibilityLabel,
  accessibilityRole,
  accessibilityState,
  accessibilityValue,
  accessible,
  children,
  className,
  disabled,
  nativeID,
  onLayout,
  onPress,
  onPressIn,
  onPressOut,
  size = "default",
  style,
  testID,
  variant = "default",
}: ButtonProps) {
  const variantStyle =
    variant === "destructive"
      ? styles.variantDestructive
      : variant === "outline"
        ? styles.variantOutline
        : variant === "secondary"
          ? styles.variantSecondary
          : variant === "ghost"
            ? styles.variantGhost
            : variant === "link"
              ? styles.variantLink
              : styles.variantDefault;
  const sizeStyle =
    size === "sm"
      ? styles.sizeSm
      : size === "lg"
        ? styles.sizeLg
        : size === "icon"
          ? styles.sizeIcon
          : styles.sizeDefault;
  const classNameStyle = className?.includes("bg-secondary")
    ? styles.secondaryOutline
    : undefined;

  return (
    <TextClassContext value={buttonTextVariants({ variant, size })}>
      <Pressable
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
        accessibilityValue={accessibilityValue}
        accessible={accessible}
        className={cn(disabled && "opacity-50", buttonVariants({ variant, size }), className)}
        disabled={disabled}
        nativeID={nativeID}
        onLayout={onLayout}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={
          typeof style === "function"
            ? style
            : [
                styles.base,
                variantStyle,
                sizeStyle,
                classNameStyle,
                disabled && styles.disabled,
                style,
              ]
        }
        testID={testID}
      >
        {children}
      </Pressable>
    </TextClassContext>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: "center",
    borderRadius: 8,
    flexDirection: "row",
    flexShrink: 0,
    gap: 8,
    justifyContent: "center",
  },
  disabled: {
    opacity: 0.5,
  },
  variantDefault: {
    backgroundColor: "#F2F2F2",
  },
  variantDestructive: {
    backgroundColor: "#E04D4D",
  },
  variantOutline: {
    backgroundColor: "#191919",
    borderColor: "#424242",
    borderWidth: 1,
  },
  variantSecondary: {
    backgroundColor: "#303030",
  },
  variantGhost: {
    backgroundColor: "transparent",
  },
  variantLink: {
    backgroundColor: "transparent",
  },
  secondaryOutline: {
    backgroundColor: "rgba(48, 48, 48, 0.8)",
    borderColor: "#424242",
    borderWidth: 1,
  },
  sizeDefault: {
    height: 40,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  sizeSm: {
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
  },
  sizeLg: {
    height: 44,
    paddingHorizontal: 24,
  },
  sizeIcon: {
    height: 40,
    paddingHorizontal: 0,
    paddingVertical: 0,
    width: 40,
  },
});

export { Button, buttonTextVariants, buttonVariants };
export type { ButtonProps };
