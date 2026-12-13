import { useMemo } from "react";
import { Linking } from "@bake-native/react";
import {
  EnrichedMarkdown,
  type LinkPressEvent,
  type MarkdownStyle,
} from "@/components/ui/markdown";

import { useTheme } from "@/hooks/use-theme";

export function WorkspaceMarkdownPreview({ markdown }: { markdown: string }) {
  const theme = useTheme();
  const markdownStyle = useMemo(() => workspaceMarkdownStyle(theme), [theme]);

  return (
    <EnrichedMarkdown
      allowFontScaling={false}
      markdown={markdown || " "}
      markdownStyle={markdownStyle}
      onLinkPress={handleMarkdownLinkPress}
      selectable
    />
  );
}

export function isMarkdownLanguage(language: string) {
  return language === "markdown" || language === "mdx";
}

function handleMarkdownLinkPress(event: LinkPressEvent) {
  const url = event.url.trim();
  if (!/^https?:\/\//i.test(url)) {
    return;
  }
  void Linking.openURL(url);
}

function workspaceMarkdownStyle(theme: ReturnType<typeof useTheme>): MarkdownStyle {
  return {
    blockquote: {
      backgroundColor: "rgba(95, 167, 255, 0.08)",
      borderColor: "#5fa7ff",
      borderWidth: 2,
      color: theme.text,
      gapWidth: 8,
      marginBottom: 10,
    },
    code: {
      backgroundColor: "rgba(255, 255, 255, 0.08)",
      borderColor: "rgba(255, 255, 255, 0.12)",
      color: "#D7E0EA",
      fontSize: 13,
    },
    codeBlock: {
      backgroundColor: theme.backgroundSelected,
      borderColor: "rgba(132, 145, 165, 0.25)",
      borderRadius: 8,
      color: theme.text,
      fontSize: 13,
      lineHeight: 19,
      marginBottom: 10,
      padding: 10,
    },
    h1: {
      color: theme.text,
      fontSize: 20,
      fontWeight: "600",
      lineHeight: 26,
      marginBottom: 10,
      marginTop: 0,
    },
    h2: {
      color: theme.text,
      fontSize: 17,
      fontWeight: "600",
      lineHeight: 23,
      marginBottom: 8,
      marginTop: 12,
    },
    h3: {
      color: theme.text,
      fontSize: 15,
      fontWeight: "600",
      lineHeight: 21,
      marginBottom: 6,
      marginTop: 10,
    },
    h4: {
      color: theme.text,
      fontSize: 14,
      fontWeight: "600",
      lineHeight: 20,
      marginBottom: 5,
      marginTop: 8,
    },
    paragraph: {
      color: theme.text,
      fontSize: 14,
      lineHeight: 21,
      marginBottom: 10,
    },
    link: {
      color: "#7CC7FF",
      underline: true,
    },
    list: {
      bulletColor: theme.textSecondary,
      color: theme.text,
      fontSize: 14,
      gapWidth: 8,
      lineHeight: 21,
      marginBottom: 10,
      marginLeft: 16,
      markerColor: theme.textSecondary,
    },
    table: {
      borderColor: "rgba(255, 255, 255, 0.12)",
      color: theme.text,
      fontSize: 13,
      headerBackgroundColor: "rgba(255, 255, 255, 0.06)",
      headerColor: theme.text,
      lineHeight: 19,
      marginBottom: 10,
    },
    thematicBreak: {
      color: "rgba(255, 255, 255, 0.12)",
      height: 1,
      marginBottom: 12,
      marginTop: 12,
    },
  };
}
