import { cn } from "@/lib/utils";
import {
  StyleSheet,
  Text as BakeText,
  type TextProps as BakeTextProps,
  type TextStyle,
} from "@bake-native/react";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { Fonts } from "@/constants/theme";

const textVariants = cva("text-base text-foreground", {
  variants: {
    variant: {
      default: "",
      h1: "text-center text-4xl font-extrabold tracking-tight",
      h2: "border-b border-border pb-2 text-3xl font-semibold tracking-tight",
      h3: "text-2xl font-semibold tracking-tight",
      h4: "text-xl font-semibold tracking-tight",
      p: "mt-3 leading-7",
      blockquote: "mt-4 border-l-2 pl-3 italic",
      code: "relative rounded bg-muted px-1.5 py-0.5 font-mono text-sm font-semibold",
      lead: "text-xl text-muted-foreground",
      large: "text-lg font-semibold",
      small: "text-sm font-medium leading-none",
      muted: "text-sm text-muted-foreground",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

type TextVariantProps = VariantProps<typeof textVariants>;
type TextVariant = NonNullable<TextVariantProps["variant"]>;

const ROLE: Partial<Record<TextVariant, BakeTextProps["role"]>> = {
  h1: "heading",
  h2: "heading",
  h3: "heading",
  h4: "heading",
};

const ARIA_LEVEL: Partial<Record<TextVariant, number>> = {
  h1: 1,
  h2: 2,
  h3: 3,
  h4: 4,
};

const TextClassContext = React.createContext<string | undefined>(undefined);

function Text({
  className,
  style,
  variant = "default",
  ...props
}: BakeTextProps &
  TextVariantProps & {
    asChild?: boolean;
    selectable?: boolean;
    ellipsizeMode?: string;
    allowFontScaling?: boolean;
    maxFontSizeMultiplier?: number;
  }) {
  const textClass = React.useContext(TextClassContext);
  const resolvedVariant = variant ?? "default";
  const {
    accessibilityHint,
    accessibilityLabel,
    accessibilityRole,
    accessibilityState,
    accessibilityValue,
    accessible,
    children,
    nativeID,
    numberOfLines,
    role,
    testID,
  } = props;
  return (
    <BakeText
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
      className={cn(textVariants({ variant }), textClass, className)}
      nativeID={nativeID}
      numberOfLines={numberOfLines}
      role={variant ? ROLE[resolvedVariant] : role}
      aria-level={variant ? ARIA_LEVEL[resolvedVariant] : props["aria-level"]}
      style={[
        styles.base,
        resolvedVariant === "h1" && fontStyles.h1,
        resolvedVariant === "h2" && fontStyles.h2,
        resolvedVariant === "h3" && fontStyles.h3,
        resolvedVariant === "h4" && fontStyles.h4,
        resolvedVariant === "large" && fontStyles.large,
        resolvedVariant === "small" && fontStyles.small,
        resolvedVariant === "code" && fontStyles.code,
        style,
      ]}
      testID={testID}
    >
      {children}
    </BakeText>
  );
}

const styles = StyleSheet.create({
  base: {
    fontFamily: Fonts.sans,
  },
});

const fontStyles = StyleSheet.create<
  Record<TextVariant, Pick<TextStyle, "fontFamily" | "fontWeight">>
>({
  default: { fontFamily: Fonts.sans, fontWeight: "400" },
  h1: { fontFamily: Fonts.sansBold, fontWeight: "800" },
  h2: { fontFamily: Fonts.sansSemiBold, fontWeight: "600" },
  h3: { fontFamily: Fonts.sansSemiBold, fontWeight: "600" },
  h4: { fontFamily: Fonts.sansSemiBold, fontWeight: "600" },
  p: { fontFamily: Fonts.sans, fontWeight: "400" },
  blockquote: { fontFamily: Fonts.sans, fontWeight: "400" },
  code: { fontFamily: Fonts.mono, fontWeight: "600" },
  lead: { fontFamily: Fonts.sans, fontWeight: "400" },
  large: { fontFamily: Fonts.sansSemiBold, fontWeight: "600" },
  small: { fontFamily: Fonts.sansMedium, fontWeight: "500" },
  muted: { fontFamily: Fonts.sans, fontWeight: "400" },
});

export { Text, TextClassContext };
