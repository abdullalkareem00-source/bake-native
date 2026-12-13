/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, Uniwind, Tamagui, Unistyles, etc.
 */

import { Platform } from "@bake-native/react";

export const Colors = {
  light: {
    text: "#F2F2F2",
    background: "#191919",
    backgroundElement: "#2A2A2A",
    backgroundSelected: "#383838",
    textSecondary: "#9A9A9A",
    textSecondaryStrong: "#A6A6A6",
    powerTrack: "#454545",
    powerBlue: "#3E96FF",
    powerViolet: "#7868FF",
    powerMagenta: "#C06DFF",
    agentGreen: "#6BBF59",
    agentViolet: "#9B84D6",
    agentCyan: "#48B9D9",
    agentTeal: "#4FB4AE",
  },
  dark: {
    text: "#F2F2F2",
    background: "#191919",
    backgroundElement: "#2A2A2A",
    backgroundSelected: "#383838",
    textSecondary: "#9A9A9A",
    textSecondaryStrong: "#A6A6A6",
    powerTrack: "#454545",
    powerBlue: "#3E96FF",
    powerViolet: "#7868FF",
    powerMagenta: "#C06DFF",
    agentGreen: "#6BBF59",
    agentViolet: "#9B84D6",
    agentCyan: "#48B9D9",
    agentTeal: "#4FB4AE",
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

const DEFAULT_FONTS = {
  sans: "Geist",
  sansBold: "Geist",
  sansMedium: "Geist",
  sansSemiBold: "Geist",
  serif: "serif",
  rounded: "Geist",
  mono: "monospace",
  monoMedium: "monospace",
} as const;

export const Fonts =
  Platform.select({
    default: DEFAULT_FONTS,
    android: {
      sans: "Geist",
      sansBold: "Geist",
      sansMedium: "Geist",
      sansSemiBold: "Geist",
      serif: "serif",
      rounded: "Geist",
      mono: "monospace",
      monoMedium: "monospace",
    },
    ios: {
      sans: "Geist",
      sansBold: "Geist",
      sansMedium: "Geist",
      sansSemiBold: "Geist",
      serif: "serif",
      rounded: "Geist",
      mono: "Menlo",
      monoMedium: "Menlo",
    },
    macos: {
      sans: "Geist",
      sansBold: "Geist",
      sansMedium: "Geist",
      sansSemiBold: "Geist",
      serif: "serif",
      rounded: "Geist",
      mono: "Menlo",
      monoMedium: "Menlo",
    },
    web: DEFAULT_FONTS,
  }) ?? DEFAULT_FONTS;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
