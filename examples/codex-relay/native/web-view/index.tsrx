import { defineCustomView } from '@bake-native/octane';

export const WebView = defineCustomView({
  name: 'WebView',
  serializePayload: (props) => ({
    backgroundColor: props.backgroundColor ?? '#191919',
    baseUrl: props.baseUrl,
    evalId: props.evalId,
    evalJs: props.evalJs,
    html: props.html,
    injectedJavaScript: props.injectedJavaScript,
    injectedJavaScriptBeforeContentLoaded: props.injectedJavaScriptBeforeContentLoaded,
    javaScriptEnabled: props.javaScriptEnabled ?? true,
    uri: props.uri,
  }),
  onEvent: (ev, props) => {
    const detail = (ev.detail ?? {}) as Record<string, unknown>;
    if (ev.type === 'message' && typeof detail.data === 'string') {
      props.onMessage?.(detail.data);
    } else if (ev.type === 'load') {
      props.onLoad?.();
    } else if (ev.type === 'error' && typeof detail.message === 'string') {
      props.onError?.({ message: detail.message });
    }
  },
});
