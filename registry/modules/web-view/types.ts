import type { WebViewErrorEvent, WebViewMessageEvent } from './WebView.native';

export type { WebViewErrorEvent, WebViewMessageEvent };

export interface WebViewProps {
  /** Optional CSS / Tailwind class name. */
  readonly className?: string;
  /** Optional native identifier. */
  readonly nativeID?: string;
  /** Optional test identifier (`data-testid` on web, `testID` on native). */
  readonly testID?: string;
  /** Optional accessibility label. */
  readonly accessibilityLabel?: string;
  /** Background color applied to the WebView surface. Defaults to `'#191919'`. */
  readonly backgroundColor?: string;
  /** Base URL for relative assets when rendering inline `html`. */
  readonly baseUrl?: string;
  /** Inline HTML document string to render. */
  readonly html?: string;
  /** JavaScript injected on document load (native). */
  readonly injectedJavaScript?: string;
  /** JavaScript injected before document scripts run. */
  readonly injectedJavaScriptBeforeContentLoaded?: string;
  /** Imperative JavaScript evaluated when `evalId` changes. */
  readonly evalJs?: string;
  /** Monotonic sequence id paired with `evalJs`. */
  readonly evalId?: number;
  /** Whether JavaScript execution is enabled. Defaults to `true`. */
  readonly javaScriptEnabled?: boolean;
  /** Accessible title for the web `<iframe>`. */
  readonly title?: string;
  /** Remote URL to load when `html` is not provided. */
  readonly uri?: string;
  /** Invoked when document loading fails. */
  readonly onError?: (event: WebViewErrorEvent) => void;
  /** Invoked when the document finishes loading. */
  readonly onLoad?: () => void;
  /** Invoked when page JS posts a message string. */
  readonly onMessage?: (data: string) => void;
}
