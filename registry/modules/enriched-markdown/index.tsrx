import { defineCustomView } from '@bake-native/octane';

export const EnrichedMarkdown = defineCustomView({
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
