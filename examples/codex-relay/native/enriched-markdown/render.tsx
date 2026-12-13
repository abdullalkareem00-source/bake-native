import { defineCustomView, type ViewProps } from '@bake-native/react';
import type { EnrichedMarkdownProps as EnrichedMarkdownBaseProps } from './types';

export type EnrichedMarkdownProps = ViewProps & EnrichedMarkdownBaseProps;

/**
 * Native implementation of `EnrichedMarkdown` backed by `BakeNativeCustomViewRegistry.register(name: "EnrichedMarkdown")`:
 * - iOS: `UITextView` + `NSAttributedString` + `BakeNativeCustomViewMeasuring` auto-height
 * - Android: `TextView` + `SpannableStringBuilder` + `setIntrinsicSizeReporter` auto-height
 * - Web: BakeNative resolves `./render.web.tsx` (semantic HTML + selection + ResizeObserver)
 */
export const EnrichedMarkdown = defineCustomView<EnrichedMarkdownProps>({
  name: 'EnrichedMarkdown',
  serializePayload: (props) => ({
    markdown: String(props.markdown ?? ''),
    markdownStyle: props.markdownStyle ?? {},
    selectable: props.selectable ?? true,
    allowFontScaling: props.allowFontScaling ?? true,
    streaming: props.streaming ?? false,
  }),
  onEvent: (ev, props) => {
    const detail = (ev.detail ?? {}) as Record<string, unknown>;
    if (ev.type === 'linkPress' && typeof detail.url === 'string') {
      props.onLinkPress?.({ url: detail.url });
    } else if (ev.type === 'linkLongPress' && typeof detail.url === 'string') {
      props.onLinkLongPress?.({ url: detail.url });
    } else if (
      ev.type === 'contentSizeChange' &&
      typeof detail.width === 'number' &&
      typeof detail.height === 'number'
    ) {
      props.onContentSizeChange?.({ width: detail.width, height: detail.height });
    }
  },
});
