// Web implementation of the WebView native view (packages/core/src/views/WebView.native.ts).
// Renders a sandboxed <iframe> inside <bake-web-view>, dispatches navigation and message
// CustomEvents, and implements history/script/messaging commands.

const DEFAULTS = /* @__PURE__ */ Object.freeze({
  allowsInlineMediaPlayback: true,
  bounces: true,
  html: null,
  javaScriptEnabled: true,
  sourceUrl: null,
  userAgent: null,
});

export function defineWebViewElement() {
  if (typeof customElements === 'undefined' || customElements.get('bake-web-view')) return;

  class WebViewElement extends HTMLElement {
    #props = { ...DEFAULTS };
    #queued = false;
    #changed = new Set(Object.keys(DEFAULTS));
    #iframe = null;
    #onWindowMessage = null;
    #currentUrl = '';

    get allowsInlineMediaPlayback() {
      return this.#props.allowsInlineMediaPlayback;
    }
    set allowsInlineMediaPlayback(value) {
      this.#set('allowsInlineMediaPlayback', value ?? DEFAULTS.allowsInlineMediaPlayback);
    }

    get bounces() {
      return this.#props.bounces;
    }
    set bounces(value) {
      this.#set('bounces', value ?? DEFAULTS.bounces);
    }

    get html() {
      return this.#props.html;
    }
    set html(value) {
      this.#set('html', value ?? DEFAULTS.html);
    }

    get javaScriptEnabled() {
      return this.#props.javaScriptEnabled;
    }
    set javaScriptEnabled(value) {
      this.#set('javaScriptEnabled', value ?? DEFAULTS.javaScriptEnabled);
    }

    get sourceUrl() {
      return this.#props.sourceUrl;
    }
    set sourceUrl(value) {
      this.#set('sourceUrl', value ?? DEFAULTS.sourceUrl);
    }

    get userAgent() {
      return this.#props.userAgent;
    }
    set userAgent(value) {
      this.#set('userAgent', value ?? DEFAULTS.userAgent);
    }

    #set(name, value) {
      if (Object.is(this.#props[name], value)) return;
      this.#props[name] = value;
      this.#changed.add(name);
      if (this.#queued) return;
      this.#queued = true;
      queueMicrotask(() => {
        this.#queued = false;
        this.flush();
      });
    }

    flush() {
      if (!this.isConnected || !this.#changed.size) return;
      const changed = this.#changed;
      this.#changed = new Set();
      this.update(changed);
    }

    connectedCallback() {
      if (!this.style.display) this.style.display = 'inline-block';
      if (!this.#iframe) {
        const iframe = document.createElement('iframe');
        iframe.style.width = '100%';
        iframe.style.height = '100%';
        iframe.style.border = '0';
        iframe.style.display = 'block';
        iframe.addEventListener('load', () => {
          const nav = this.#navigationEvent(false);
          this.dispatchEvent(new CustomEvent('loadend', { detail: nav }));
          this.dispatchEvent(new CustomEvent('navigationchange', { detail: nav }));
        });
        iframe.addEventListener('error', () => {
          this.dispatchEvent(
            new CustomEvent('loaderror', {
              detail: {
                code: 'E_LOAD_FAILED',
                description: 'Failed to load iframe content',
                url: this.#currentUrl,
              },
            }),
          );
        });
        this.#iframe = iframe;
        this.appendChild(iframe);
      }
      this.#onWindowMessage = (event) => {
        if (!this.#iframe || event.source !== this.#iframe.contentWindow) return;
        const data = typeof event.data === 'string' ? event.data : JSON.stringify(event.data);
        this.dispatchEvent(
          new CustomEvent('message', {
            detail: { data, origin: event.origin || '' },
          }),
        );
      };
      window.addEventListener('message', this.#onWindowMessage);
      this.flush();
    }

    disconnectedCallback() {
      if (this.#onWindowMessage) {
        window.removeEventListener('message', this.#onWindowMessage);
        this.#onWindowMessage = null;
      }
    }

    #navigationEvent(loading) {
      let url = this.#currentUrl;
      let title = '';
      try {
        const doc = this.#iframe?.contentDocument;
        if (doc) {
          title = doc.title || '';
          if (doc.location?.href && doc.location.href !== 'about:blank') url = doc.location.href;
        }
      } catch {
        // Cross-origin frame: keep last known URL and empty title.
      }
      return {
        canGoBack: false,
        canGoForward: false,
        loading,
        title,
        url,
      };
    }

    update(changed) {
      if (!this.#iframe) return;
      if (changed.has('javaScriptEnabled')) {
        const tokens = ['allow-same-origin', 'allow-forms', 'allow-popups'];
        if (this.javaScriptEnabled) tokens.unshift('allow-scripts');
        this.#iframe.setAttribute('sandbox', tokens.join(' '));
      }
      if (changed.has('html') || changed.has('sourceUrl')) {
        if (this.html !== null) {
          this.#currentUrl = 'about:srcdoc';
          this.dispatchEvent(new CustomEvent('loadstart', { detail: this.#navigationEvent(true) }));
          this.#iframe.removeAttribute('src');
          this.#iframe.srcdoc = this.html;
        } else if (this.sourceUrl !== null) {
          this.#currentUrl = this.sourceUrl;
          this.dispatchEvent(new CustomEvent('loadstart', { detail: this.#navigationEvent(true) }));
          this.#iframe.removeAttribute('srcdoc');
          this.#iframe.src = this.sourceUrl;
        }
      }
    }

    async goBack() {
      this.#iframe?.contentWindow?.history.back();
    }

    async goForward() {
      this.#iframe?.contentWindow?.history.forward();
    }

    async reload() {
      if (!this.#iframe) return;
      try {
        this.#iframe.contentWindow?.location.reload();
      } catch {
        if (this.html !== null) this.#iframe.srcdoc = this.html;
        else if (this.sourceUrl !== null) this.#iframe.src = this.sourceUrl;
      }
    }

    async stopLoading() {
      try {
        this.#iframe?.contentWindow?.stop();
      } catch {
        // Ignore cross-origin security restrictions.
      }
    }

    async injectJavaScript(script) {
      const win = this.#iframe?.contentWindow;
      if (!win) {
        throw Object.assign(new Error('WebView is not mounted'), { code: 'E_DETACHED' });
      }
      try {
        win.eval(script);
      } catch (err) {
        throw Object.assign(new Error(`WebView.injectJavaScript failed: ${err?.message ?? err}`), {
          code: 'E_UNAVAILABLE',
        });
      }
    }

    async postMessage(data) {
      const win = this.#iframe?.contentWindow;
      if (!win) {
        throw Object.assign(new Error('WebView is not mounted'), { code: 'E_DETACHED' });
      }
      win.postMessage(data, '*');
    }
  }

  customElements.define('bake-web-view', WebViewElement);
}
