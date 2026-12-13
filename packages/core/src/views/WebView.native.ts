import type { NativeView } from '@bake-native/core';

export interface NavigationEvent {
  url: string;
  title: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
}

export interface WebViewError {
  code: string;
  description: string;
  url: string;
}

export interface WebMessage {
  data: string;
  origin: string;
}

/**
 * Embedded web browser view: WKWebView on iOS / macOS, WebView on Android, WebView2 on Windows, and a sandboxed <iframe> on the web.
 * @role region
 * @size css
 * @interactive
 */
export interface WebView extends NativeView {
  /** Remote URL to load (https: or http:). */
  sourceUrl?: string;
  /** Inline HTML document string to render instead of a remote URL. */
  html?: string;
  /**
   * Enable JavaScript execution inside the web view.
   * @default true
   */
  javaScriptEnabled?: boolean;
  /** Custom User-Agent header string sent with requests. */
  userAgent?: string;
  /**
   * Allow HTML5 videos to play inline rather than forcing fullscreen playback.
   * @default true
   */
  allowsInlineMediaPlayback?: boolean;
  /**
   * Enable scroll bounce at content edges on platforms that support it.
   * @default true
   */
  bounces?: boolean;
  /** Navigation started loading a document. */
  onLoadStart(event: NavigationEvent): void;
  /** Navigation finished loading a document. */
  onLoadEnd(event: NavigationEvent): void;
  /** Navigation failed to load a document. */
  onLoadError(event: WebViewError): void;
  /** Current URL, title, or history navigation state changed. */
  onNavigationChange(event: NavigationEvent): void;
  /** A message was posted from the web view content via postMessage. */
  onMessage(event: WebMessage): void;
  /** Navigate back one entry in the session history. */
  goBack(): Promise<void>;
  /** Navigate forward one entry in the session history. */
  goForward(): Promise<void>;
  /** Reload the current document. */
  reload(): Promise<void>;
  /** Stop loading the current document. */
  stopLoading(): Promise<void>;
  /** Evaluate a JavaScript snippet in the context of the loaded document. */
  injectJavaScript(script: string): Promise<void>;
  /** Deliver a string message to the loaded document. */
  postMessage(data: string): Promise<void>;
}
