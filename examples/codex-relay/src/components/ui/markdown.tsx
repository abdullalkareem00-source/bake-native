import { Text, View } from '@bake-native/react';
import { Fragment, useMemo, type ReactNode } from 'react';
import {
  EnrichedMarkdown as NativeMarkdown,
  isSafeLinkUrl,
  parseMarkdown,
  type EnrichedMarkdownProps,
  type InlineNode,
} from '../../../native/enriched-markdown';

export type { LinkPressEvent, MarkdownStyle } from '../../../native/enriched-markdown';

// GPUI has no measured EnrichedMarkdown view. Match the web renderer's semantic HTML and styles.
function DesktopMarkdown({ markdown, markdownStyle: theme, onLinkPress }: EnrichedMarkdownProps) {
  const blocks = useMemo(() => parseMarkdown(markdown), [markdown]);
  const paragraph = theme?.paragraph;
  const baseColor = paragraph?.color ?? '#F4F4F5';
  const baseFontSize = paragraph?.fontSize ?? 15;
  const baseLineHeight = paragraph?.lineHeight ?? 22;

  function inline(nodes: readonly InlineNode[]): ReactNode {
    return nodes.map((node, i) => {
      if (node.kind === 'text') return <Fragment key={i}>{node.text}</Fragment>;
      if (node.kind === 'code')
        return (
          <code
            key={i}
            style={{
              fontSize: theme?.code?.fontSize ?? Math.round(baseFontSize * 0.88),
              color: theme?.code?.color ?? baseColor,
              backgroundColor: theme?.code?.backgroundColor ?? 'rgba(128, 128, 128, 0.18)',
              borderRadius: 4,
              paddingTop: 1,
              paddingBottom: 1,
              paddingLeft: 5,
              paddingRight: 5,
            }}
          >
            {node.text}
          </code>
        );
      const body = inline(node.children);
      if (node.kind === 'link') {
        return onLinkPress && isSafeLinkUrl(node.url) ? (
          <a key={i} role="link" style={{ color: theme?.link?.color ?? '#60A5FA' }} onClick={() => onLinkPress({ url: node.url })}>
            {body}
          </a>
        ) : (
          body
        );
      }
      if (node.kind === 'strong') {
        return (
          <strong key={i} style={theme?.strong?.color ? { color: theme.strong.color } : undefined}>
            {body}
          </strong>
        );
      }
      if (node.kind === 'em') {
        return (
          <em key={i} style={theme?.em?.color ? { color: theme.em.color } : undefined}>
            {body}
          </em>
        );
      }
      if (node.kind === 'strongEm') {
        return (
          <strong key={i} style={theme?.strong?.color ? { color: theme.strong.color } : undefined}>
            <em>{body}</em>
          </strong>
        );
      }
      return (
        <span key={i} style={{ color: theme?.strikethrough?.color ?? '#999999' }}>
          {body}
        </span>
      );
    });
  }

  return (
    <article>
      {blocks.map((block, i) => {
        switch (block.kind) {
          case 'paragraph':
            return (
              <p
                key={i}
                style={{
                  marginTop: 0,
                  marginRight: 0,
                  marginBottom: paragraph?.marginBottom ?? 8,
                  marginLeft: 0,
                  color: baseColor,
                  fontSize: baseFontSize,
                  lineHeight: baseLineHeight,
                }}
              >
                {inline(block.tokens)}
              </p>
            );
          case 'blockquote':
            return (
              <blockquote
                key={i}
                style={{
                  marginTop: 4,
                  marginRight: 0,
                  marginBottom: theme?.blockquote?.marginBottom ?? 10,
                  marginLeft: 0,
                  paddingLeft: theme?.blockquote?.gapWidth ?? 12,
                  color: theme?.blockquote?.color ?? '#A1A1AA',
                  fontSize: baseFontSize,
                  lineHeight: baseLineHeight,
                }}
              >
                {inline(block.tokens)}
              </blockquote>
            );
          case 'heading': {
            const style = theme?.[`h${block.level}`];
            const defaultSizes = [22, 19, 17, 16, 15, 14];
            const fs = style?.fontSize ?? defaultSizes[block.level - 1]!;
            const lh = style?.lineHeight ?? Math.round(fs * 1.35);
            const headingStyle = {
              marginTop: style?.marginTop ?? (i === 0 ? 0 : 10),
              marginRight: 0,
              marginBottom: style?.marginBottom ?? 6,
              marginLeft: 0,
              color: style?.color ?? baseColor,
              fontSize: fs,
              lineHeight: lh,
              fontWeight: 'bold' as const,
            };
            const content = inline(block.tokens);
            if (block.level === 1) return <h1 key={i} style={headingStyle}>{content}</h1>;
            if (block.level === 2) return <h2 key={i} style={headingStyle}>{content}</h2>;
            if (block.level === 3) return <h3 key={i} style={headingStyle}>{content}</h3>;
            if (block.level === 4) return <h4 key={i} style={headingStyle}>{content}</h4>;
            if (block.level === 5) return <h5 key={i} style={headingStyle}>{content}</h5>;
            return <h6 key={i} style={headingStyle}>{content}</h6>;
          }
          case 'codeBlock':
            return (
              <pre
                key={i}
                style={{
                  marginTop: 4,
                  marginRight: 0,
                  marginBottom: theme?.codeBlock?.marginBottom ?? 10,
                  marginLeft: 0,
                  color: theme?.codeBlock?.color ?? '#E4E4E7',
                  fontSize: theme?.codeBlock?.fontSize ?? 13,
                  lineHeight: theme?.codeBlock?.lineHeight ?? 19,
                  backgroundColor: theme?.codeBlock?.backgroundColor ?? 'rgba(255, 255, 255, 0.06)',
                  borderRadius: theme?.codeBlock?.borderRadius ?? 8,
                  padding: theme?.codeBlock?.padding ?? 12,
                }}
              >
                <code>{block.code}</code>
              </pre>
            );
          case 'bulletList':
          case 'orderedList':
            return block.items.map((item, j) => (
              <Text key={`${i}-${j}`} style={{ color: baseColor, marginLeft: item.depth * 16 }}>
                {block.kind === 'orderedList'
                  ? `${item.index}. `
                  : item.checked === undefined
                    ? '• '
                    : item.checked
                      ? '☑ '
                      : '☐ '}
                {inline(item.tokens)}
              </Text>
            ));
          case 'table':
            return [block.headers, ...block.rows].map((row, j) => (
              <View key={`${i}-${j}`} style={{ flexDirection: 'row' }}>
                {row.map((cell, k) => (
                  <Text key={k} style={{ flex: 1, color: baseColor }}>
                    {inline(cell)}
                  </Text>
                ))}
              </View>
            ));
          case 'thematicBreak':
            return <hr key={i} style={{ height: 1, backgroundColor: theme?.thematicBreak?.color ?? '#424242' }} />;
        }
      })}
    </article>
  );
}

export const EnrichedMarkdown =
  import.meta.env.BAKE_TARGET === 'mac' || import.meta.env.BAKE_TARGET === 'windows' ? DesktopMarkdown : NativeMarkdown;
