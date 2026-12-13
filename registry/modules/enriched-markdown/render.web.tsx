import { Fragment, useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { StyleSheet, type ViewProps } from '@bake-native/react';
import { isSafeLinkUrl, parseMarkdown, type BlockNode, type InlineNode } from './parser';
import type { EnrichedMarkdownProps as EnrichedMarkdownBaseProps, MarkdownStyle } from './types';

export type EnrichedMarkdownProps = ViewProps & EnrichedMarkdownBaseProps;

function renderInline(
  nodes: readonly InlineNode[],
  style: MarkdownStyle | undefined,
  onLinkPress: EnrichedMarkdownProps['onLinkPress'],
  onLinkLongPress: EnrichedMarkdownProps['onLinkLongPress'],
  keyPrefix: string,
) {
  return nodes.map((node, i) => {
    const key = `${keyPrefix}-${i}`;
    switch (node.kind) {
      case 'text':
        return <Fragment key={key}>{node.text}</Fragment>;
      case 'strong':
        return (
          <strong key={key} style={style?.strong?.color ? { color: style.strong.color } : undefined}>
            {renderInline(node.children, style, onLinkPress, onLinkLongPress, key)}
          </strong>
        );
      case 'em':
        return (
          <em key={key} style={style?.em?.color ? { color: style.em.color } : undefined}>
            {renderInline(node.children, style, onLinkPress, onLinkLongPress, key)}
          </em>
        );
      case 'strongEm':
        return (
          <strong key={key} style={style?.strong?.color ? { color: style.strong.color } : undefined}>
            <em>{renderInline(node.children, style, onLinkPress, onLinkLongPress, key)}</em>
          </strong>
        );
      case 'strike':
        return (
          <del key={key} style={style?.strikethrough?.color ? { color: style.strikethrough.color } : undefined}>
            {renderInline(node.children, style, onLinkPress, onLinkLongPress, key)}
          </del>
        );
      case 'code':
        return (
          <code
            key={key}
            style={{
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
              fontSize: style?.code?.fontSize ?? '0.88em',
              color: style?.code?.color ?? 'inherit',
              backgroundColor: style?.code?.backgroundColor ?? 'rgba(128, 128, 128, 0.18)',
              borderRadius: 4,
              padding: '1px 5px',
            }}
          >
            {node.text}
          </code>
        );
      case 'link': {
        const safeHref = isSafeLinkUrl(node.url) ? node.url : '#';
        return (
          <a
            href={safeHref}
            key={key}
            onClick={(e) => {
              if (onLinkPress) {
                e.preventDefault();
                onLinkPress({ url: node.url });
              }
            }}
            onContextMenu={(e) => {
              if (onLinkLongPress) {
                e.preventDefault();
                onLinkLongPress({ url: node.url });
              }
            }}
            rel="noopener noreferrer"
            style={{
              color: style?.link?.color ?? '#60A5FA',
              textDecoration: style?.link?.underline === false ? 'none' : 'underline',
              cursor: 'pointer',
            }}
            target="_blank"
          >
            {renderInline(node.children, style, onLinkPress, onLinkLongPress, key)}
          </a>
        );
      }
    }
  });
}

function renderBlock(
  block: BlockNode,
  index: number,
  ms: MarkdownStyle | undefined,
  onLinkPress: EnrichedMarkdownProps['onLinkPress'],
  onLinkLongPress: EnrichedMarkdownProps['onLinkLongPress'],
) {
  const key = `blk-${index}`;
  const baseColor = ms?.paragraph?.color ?? '#F4F4F5';
  const baseFontSize = ms?.paragraph?.fontSize ?? 15;
  const baseLineHeight = ms?.paragraph?.lineHeight ?? 22;

  switch (block.kind) {
    case 'heading': {
      const hKey = `h${block.level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
      const hs = ms?.[hKey];
      const defaultSizes = [22, 19, 17, 16, 15, 14];
      const fs = hs?.fontSize ?? defaultSizes[block.level - 1]!;
      const lh = hs?.lineHeight ?? Math.round(fs * 1.35);
      const headingStyle: CSSProperties = {
        margin: `${hs?.marginTop ?? (index === 0 ? 0 : 10)}px 0 ${hs?.marginBottom ?? 6}px 0`,
        fontSize: fs,
        lineHeight: `${lh}px`,
        fontWeight: (hs?.fontWeight ?? '700') as CSSProperties['fontWeight'],
        color: hs?.color ?? baseColor,
      };
      const content = renderInline(block.tokens, ms, onLinkPress, onLinkLongPress, key);
      if (block.level === 1) return <h1 key={key} style={headingStyle}>{content}</h1>;
      if (block.level === 2) return <h2 key={key} style={headingStyle}>{content}</h2>;
      if (block.level === 3) return <h3 key={key} style={headingStyle}>{content}</h3>;
      if (block.level === 4) return <h4 key={key} style={headingStyle}>{content}</h4>;
      if (block.level === 5) return <h5 key={key} style={headingStyle}>{content}</h5>;
      return <h6 key={key} style={headingStyle}>{content}</h6>;
    }
    case 'paragraph':
      return (
        <p
          key={key}
          style={{
            margin: `0 0 ${ms?.paragraph?.marginBottom ?? 8}px 0`,
            fontSize: baseFontSize,
            lineHeight: `${baseLineHeight}px`,
            color: baseColor,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {renderInline(block.tokens, ms, onLinkPress, onLinkLongPress, key)}
        </p>
      );
    case 'codeBlock':
      return (
        <pre
          data-language={block.language || undefined}
          key={key}
          style={{
            margin: `4px 0 ${ms?.codeBlock?.marginBottom ?? 10}px 0`,
            padding: ms?.codeBlock?.padding ?? 12,
            borderRadius: ms?.codeBlock?.borderRadius ?? 8,
            backgroundColor: ms?.codeBlock?.backgroundColor ?? 'rgba(255, 255, 255, 0.06)',
            border: `1px solid ${ms?.codeBlock?.borderColor ?? 'rgba(255, 255, 255, 0.12)'}`,
            color: ms?.codeBlock?.color ?? '#E4E4E7',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
            fontSize: ms?.codeBlock?.fontSize ?? 13,
            lineHeight: `${ms?.codeBlock?.lineHeight ?? 19}px`,
            overflowX: 'auto',
            whiteSpace: 'pre',
          }}
        >
          <code>{block.code}</code>
        </pre>
      );
    case 'blockquote':
      return (
        <blockquote
          key={key}
          style={{
            margin: `4px 0 ${ms?.blockquote?.marginBottom ?? 10}px 0`,
            paddingLeft: ms?.blockquote?.gapWidth ?? 12,
            borderLeft: `${ms?.blockquote?.borderWidth ?? 3}px solid ${ms?.blockquote?.borderColor ?? 'rgba(255, 255, 255, 0.28)'}`,
            backgroundColor: ms?.blockquote?.backgroundColor,
            color: ms?.blockquote?.color ?? '#A1A1AA',
            fontSize: baseFontSize,
            lineHeight: `${baseLineHeight}px`,
          }}
        >
          {renderInline(block.tokens, ms, onLinkPress, onLinkLongPress, key)}
        </blockquote>
      );
    case 'bulletList':
      return (
        <ul
          key={key}
          style={{
            margin: `0 0 ${ms?.list?.marginBottom ?? 8}px 0`,
            paddingLeft: ms?.list?.marginLeft ?? 20,
            fontSize: ms?.list?.fontSize ?? baseFontSize,
            lineHeight: `${ms?.list?.lineHeight ?? baseLineHeight}px`,
            color: ms?.list?.color ?? baseColor,
          }}
        >
          {block.items.map((item, idx) => (
            <li
              key={`${key}-li-${idx}`}
              style={{
                marginLeft: item.depth * 14,
                listStyleType: item.checked !== undefined ? 'none' : 'disc',
                marginBottom: 4,
              }}
            >
              {item.checked !== undefined ? (item.checked ? '☑ ' : '☐ ') : null}
              {renderInline(item.tokens, ms, onLinkPress, onLinkLongPress, `${key}-li-${idx}`)}
            </li>
          ))}
        </ul>
      );
    case 'orderedList':
      return (
        <ol
          key={key}
          start={block.items[0]?.index ?? 1}
          style={{
            margin: `0 0 ${ms?.list?.marginBottom ?? 8}px 0`,
            paddingLeft: ms?.list?.marginLeft ?? 22,
            fontSize: ms?.list?.fontSize ?? baseFontSize,
            lineHeight: `${ms?.list?.lineHeight ?? baseLineHeight}px`,
            color: ms?.list?.color ?? baseColor,
          }}
        >
          {block.items.map((item, idx) => (
            <li key={`${key}-ol-${idx}`} style={{ marginLeft: item.depth * 14, marginBottom: 4 }}>
              {renderInline(item.tokens, ms, onLinkPress, onLinkLongPress, `${key}-ol-${idx}`)}
            </li>
          ))}
        </ol>
      );
    case 'table':
      return (
        <table
          key={key}
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            margin: `4px 0 ${ms?.table?.marginBottom ?? 10}px 0`,
            fontSize: ms?.table?.fontSize ?? 13,
            lineHeight: `${ms?.table?.lineHeight ?? 19}px`,
            color: ms?.table?.color ?? baseColor,
          }}
        >
          <thead>
            <tr>
              {block.headers.map((cell, ci) => (
                <th
                  key={`${key}-th-${ci}`}
                  style={{
                    textAlign: 'left',
                    padding: '6px 10px',
                    fontWeight: 600,
                    color: ms?.table?.headerColor ?? baseColor,
                    backgroundColor: ms?.table?.headerBackgroundColor ?? 'rgba(255, 255, 255, 0.06)',
                    border: `1px solid ${ms?.table?.borderColor ?? 'rgba(255, 255, 255, 0.14)'}`,
                  }}
                >
                  {renderInline(cell, ms, onLinkPress, onLinkLongPress, `${key}-th-${ci}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, ri) => (
              <tr key={`${key}-tr-${ri}`}>
                {row.map((cell, ci) => (
                  <td
                    key={`${key}-td-${ri}-${ci}`}
                    style={{
                      padding: '6px 10px',
                      border: `1px solid ${ms?.table?.borderColor ?? 'rgba(255, 255, 255, 0.14)'}`,
                    }}
                  >
                    {renderInline(cell, ms, onLinkPress, onLinkLongPress, `${key}-td-${ri}-${ci}`)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case 'thematicBreak':
      return (
        <hr
          key={key}
          style={{
            border: 'none',
            borderTop: `${ms?.thematicBreak?.height ?? 1}px solid ${ms?.thematicBreak?.color ?? 'rgba(255, 255, 255, 0.16)'}`,
            margin: `${ms?.thematicBreak?.marginTop ?? 12}px 0 ${ms?.thematicBreak?.marginBottom ?? 12}px 0`,
          }}
        />
      );
  }
}

/**
 * Web implementation of `EnrichedMarkdown` rendering semantic HTML with native selection,
 * interactive link callbacks, and `ResizeObserver` content-size reporting.
 */
export function EnrichedMarkdown({
  accessibilityLabel,
  markdown,
  markdownStyle,
  onContentSizeChange,
  onLinkLongPress,
  onLinkPress,
  selectable = true,
  streaming = false,
  style,
  testID,
}: EnrichedMarkdownProps) {
  const rootRef = useRef<HTMLElement | null>(null);
  const onSizeRef = useRef(onContentSizeChange);
  onSizeRef.current = onContentSizeChange;

  const blocks = useMemo(() => parseMarkdown(markdown), [markdown]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || !onSizeRef.current) return;
    const report = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        onSizeRef.current?.({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };
    report();
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(report);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [markdown]);

  const flat = StyleSheet.flatten(style) as CSSProperties | undefined;

  return (
    <article
      aria-label={accessibilityLabel}
      data-selectable={selectable ? 'true' : 'false'}
      data-streaming={streaming ? 'true' : 'false'}
      data-testid={testID}
      ref={rootRef}
      style={{
        display: 'block',
        width: '100%',
        userSelect: selectable ? 'text' : 'none',
        WebkitUserSelect: selectable ? 'text' : 'none',
        ...flat,
      }}
    >
      {blocks.map((block, index) => renderBlock(block, index, markdownStyle, onLinkPress, onLinkLongPress))}
    </article>
  );
}
