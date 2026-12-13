import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, type ViewProps } from '@bake-native/react';
import type { WebViewProps as WebViewBaseProps } from './types';

export type WebViewProps = ViewProps & WebViewBaseProps;

function injectIntoHtml(html: string, beforeLoad?: string): string {
  const bridge =
    'window.ReactNativeWebView=window.ReactNativeWebView||{postMessage:function(d){window.parent.postMessage(String(d),"*");}};';
  const snippet = `<script>${bridge}${beforeLoad ? `\n${beforeLoad}` : ''}</script>`;
  const idx = html.search(/<head>/i);
  if (idx >= 0) {
    return html.slice(0, idx + 6) + snippet + html.slice(idx + 6);
  }
  return snippet + html;
}

/**
 * Web implementation of `WebView` using a sandboxed `<iframe>` and `window.message` listener.
 */
export function WebView({
  backgroundColor = '#191919',
  evalId,
  evalJs,
  html,
  injectedJavaScript,
  injectedJavaScriptBeforeContentLoaded,
  onLoad,
  onMessage,
  style,
  testID,
  title = 'WebView',
  uri,
}: WebViewProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const onMessageRef = useRef(onMessage);
  const lastEvalIdRef = useRef<number | undefined>(undefined);
  onMessageRef.current = onMessage;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = (event: MessageEvent) => {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const data = typeof event.data === 'string' ? event.data : JSON.stringify(event.data);
      onMessageRef.current?.(data);
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  useEffect(() => {
    if (!evalJs || evalId === undefined || evalId === lastEvalIdRef.current) return;
    lastEvalIdRef.current = evalId;
    try {
      const win = iframeRef.current?.contentWindow as (Window & { eval?: (s: string) => unknown }) | null | undefined;
      win?.eval?.(evalJs);
    } catch {
      // Cross-origin iframes reject direct eval.
    }
  }, [evalId, evalJs]);

  const preparedHtml = useMemo(
    () => (html ? injectIntoHtml(html, injectedJavaScriptBeforeContentLoaded) : undefined),
    [html, injectedJavaScriptBeforeContentLoaded],
  );

  const flat = StyleSheet.flatten(style) as Record<string, unknown> | undefined;
  const hasFlex = typeof flat?.flex === 'number' && flat.flex > 0;
  return (
    <iframe
      data-testid={testID}
      onLoad={() => {
        if (injectedJavaScript) {
          try {
            const win = iframeRef.current?.contentWindow as
              | (Window & { eval?: (s: string) => unknown })
              | null
              | undefined;
            win?.eval?.(injectedJavaScript);
          } catch {}
        }
        onLoad?.();
      }}
      ref={iframeRef}
      sandbox="allow-scripts allow-same-origin"
      src={preparedHtml ? undefined : uri}
      srcDoc={preparedHtml}
      style={{
        backgroundColor,
        border: 'none',
        display: 'block',
        flex: hasFlex ? (flat?.flex as number) : undefined,
        height: typeof flat?.height === 'number' ? flat.height : hasFlex ? '100%' : 240,
        width: '100%',
        borderRadius: typeof flat?.borderRadius === 'number' ? flat.borderRadius : 0,
      }}
      title={title}
    />
  );
}
