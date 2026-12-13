import type { ContentSizeEvent, LinkPressEvent } from './EnrichedMarkdown.native';

export type { ContentSizeEvent, LinkPressEvent };

export interface MarkdownTextStyle {
  readonly color?: string;
  readonly fontSize?: number;
  readonly fontWeight?: string;
  readonly lineHeight?: number;
  readonly marginTop?: number;
  readonly marginBottom?: number;
}

export interface MarkdownCodeStyle {
  readonly color?: string;
  readonly backgroundColor?: string;
  readonly borderColor?: string;
  readonly fontSize?: number;
}

export interface MarkdownCodeBlockStyle {
  readonly color?: string;
  readonly backgroundColor?: string;
  readonly borderColor?: string;
  readonly borderRadius?: number;
  readonly fontSize?: number;
  readonly lineHeight?: number;
  readonly padding?: number;
  readonly marginBottom?: number;
}

export interface MarkdownBlockquoteStyle {
  readonly color?: string;
  readonly backgroundColor?: string;
  readonly borderColor?: string;
  readonly borderWidth?: number;
  readonly gapWidth?: number;
  readonly marginBottom?: number;
}

export interface MarkdownLinkStyle {
  readonly color?: string;
  readonly underline?: boolean;
}

export interface MarkdownListStyle {
  readonly color?: string;
  readonly bulletColor?: string;
  readonly markerColor?: string;
  readonly fontSize?: number;
  readonly lineHeight?: number;
  readonly marginLeft?: number;
  readonly gapWidth?: number;
  readonly marginBottom?: number;
}

export interface MarkdownTableStyle {
  readonly color?: string;
  readonly headerColor?: string;
  readonly headerBackgroundColor?: string;
  readonly borderColor?: string;
  readonly fontSize?: number;
  readonly lineHeight?: number;
  readonly marginBottom?: number;
}

export interface MarkdownThematicBreakStyle {
  readonly color?: string;
  readonly height?: number;
  readonly marginTop?: number;
  readonly marginBottom?: number;
}

export interface MarkdownStyle {
  readonly paragraph?: MarkdownTextStyle;
  readonly h1?: MarkdownTextStyle;
  readonly h2?: MarkdownTextStyle;
  readonly h3?: MarkdownTextStyle;
  readonly h4?: MarkdownTextStyle;
  readonly h5?: MarkdownTextStyle;
  readonly h6?: MarkdownTextStyle;
  readonly strong?: { readonly color?: string };
  readonly em?: { readonly color?: string };
  readonly strikethrough?: { readonly color?: string };
  readonly code?: MarkdownCodeStyle;
  readonly codeBlock?: MarkdownCodeBlockStyle;
  readonly blockquote?: MarkdownBlockquoteStyle;
  readonly link?: MarkdownLinkStyle;
  readonly list?: MarkdownListStyle;
  readonly table?: MarkdownTableStyle;
  readonly thematicBreak?: MarkdownThematicBreakStyle;
}

export interface EnrichedMarkdownProps {
  /** Optional CSS / Tailwind class name. */
  readonly className?: string;
  /** Optional native identifier. */
  readonly nativeID?: string;
  /** Optional test identifier (`data-testid` on web, `testID` on native). */
  readonly testID?: string;
  /** Optional accessibility label. */
  readonly accessibilityLabel?: string;
  /** Markdown source text (GFM: headings, inline bold/italic/strike/code/links, lists, quotes, fences, tables, HR). */
  readonly markdown: string;
  /** Optional visual theme overrides matching `react-native-enriched-markdown` style ergonomics. */
  readonly markdownStyle?: MarkdownStyle;
  /** Allow native text selection & copy handles. Defaults to `true`. */
  readonly selectable?: boolean;
  /** Respect OS dynamic type / font scale. Defaults to `true`. */
  readonly allowFontScaling?: boolean;
  /** Hint that content is actively streaming token-by-token. Defaults to `false`. */
  readonly streaming?: boolean;
  /** Called when a user taps a link (`url` string). */
  readonly onLinkPress?: (event: LinkPressEvent) => void;
  /** Called when a user long-presses a link (`url` string). */
  readonly onLinkLongPress?: (event: LinkPressEvent) => void;
  /** Called when native/web content height updates (e.g. during streaming). */
  readonly onContentSizeChange?: (event: ContentSizeEvent) => void;
}
