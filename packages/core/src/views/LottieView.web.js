// Web implementation of the LottieView native view (packages/core/src/views/LottieView.native.ts).
// Loads Lottie JSON data (inline or remote), tracks normalized playback progress on a rAF clock,
// dispatches load/finish/error events, and implements play/pause/reset/seek commands.

const DEFAULTS = /* @__PURE__ */ Object.freeze({
  autoPlay: false,
  loop: true,
  progress: 0,
  resizeMode: 'contain',
  source: null,
  speed: 1,
});

export function defineLottieViewElement() {
  if (typeof customElements === 'undefined' || customElements.get('bake-lottie-view')) return;

  class LottieViewElement extends HTMLElement {
    #props = { ...DEFAULTS };
    #queued = false;
    #changed = new Set(Object.keys(DEFAULTS));
    #stage = null;
    #animation = null;
    #durationMs = 1000;
    #currentProgress = 0;
    #playing = false;
    #rafId = 0;
    #lastTick = 0;
    #loadSeq = 0;

    get autoPlay() {
      return this.#props.autoPlay;
    }
    set autoPlay(value) {
      this.#set('autoPlay', value ?? DEFAULTS.autoPlay);
    }

    get loop() {
      return this.#props.loop;
    }
    set loop(value) {
      this.#set('loop', value ?? DEFAULTS.loop);
    }

    get progress() {
      return this.#props.progress;
    }
    set progress(value) {
      this.#set('progress', value ?? DEFAULTS.progress);
    }

    get resizeMode() {
      return this.#props.resizeMode;
    }
    set resizeMode(value) {
      this.#set('resizeMode', value ?? DEFAULTS.resizeMode);
    }

    get source() {
      return this.#props.source;
    }
    set source(value) {
      this.#set('source', value ?? DEFAULTS.source);
    }

    get speed() {
      return this.#props.speed;
    }
    set speed(value) {
      this.#set('speed', value ?? DEFAULTS.speed);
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
      const cs = getComputedStyle(this);
      if (!this.style.width && cs.width === 'auto') this.style.width = '200px';
      if (!this.style.aspectRatio && cs.aspectRatio === 'auto') this.style.aspectRatio = '200 / 200';
      if (!this.#stage) {
        const stage = document.createElement('div');
        stage.style.width = '100%';
        stage.style.height = '100%';
        stage.style.display = 'flex';
        stage.style.alignItems = 'center';
        stage.style.justifyContent = 'center';
        stage.style.overflow = 'hidden';
        this.#stage = stage;
        this.appendChild(stage);
      }
      this.flush();
    }

    disconnectedCallback() {
      this.#stopLoop();
    }

    #stopLoop() {
      this.#playing = false;
      if (this.#rafId) {
        cancelAnimationFrame(this.#rafId);
        this.#rafId = 0;
      }
    }

    #startLoop() {
      if (this.#playing || !this.#animation) return;
      this.#playing = true;
      this.#lastTick = performance.now();
      const step = (now) => {
        if (!this.#playing) return;
        const dt = now - this.#lastTick;
        this.#lastTick = now;
        const delta = (dt / this.#durationMs) * this.speed;
        let next = this.#currentProgress + delta;
        if (next >= 1 || next < 0) {
          if (this.loop) {
            next = ((next % 1) + 1) % 1;
          } else {
            this.#currentProgress = next >= 1 ? 1 : 0;
            this.#renderFrame();
            this.#stopLoop();
            this.dispatchEvent(new CustomEvent('finish', { detail: null }));
            return;
          }
        }
        this.#currentProgress = next;
        this.#renderFrame();
        this.#rafId = requestAnimationFrame(step);
      };
      this.#rafId = requestAnimationFrame(step);
    }

    #renderFrame() {
      if (!this.#stage) return;
      this.#stage.dataset.progress = this.#currentProgress.toFixed(4);
      this.#stage.dataset.resizeMode = this.resizeMode;
    }

    async #loadSource(src) {
      const seq = ++this.#loadSeq;
      this.#stopLoop();
      this.#animation = null;
      if (!src) return;
      try {
        let data;
        const trimmed = src.trim();
        if (trimmed.startsWith('{')) {
          data = JSON.parse(trimmed);
        } else {
          const res = await fetch(src);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          data = await res.json();
        }
        if (seq !== this.#loadSeq || !this.isConnected) return;
        const ip = typeof data.ip === 'number' ? data.ip : 0;
        const op = typeof data.op === 'number' ? data.op : 60;
        const fr = typeof data.fr === 'number' && data.fr > 0 ? data.fr : 60;
        this.#animation = data;
        this.#durationMs = Math.max(16, ((op - ip) / fr) * 1000);
        this.#currentProgress = Math.min(1, Math.max(0, this.progress));
        this.#renderFrame();
        this.dispatchEvent(new CustomEvent('load', { detail: null }));
        if (this.autoPlay) this.#startLoop();
      } catch (err) {
        if (seq !== this.#loadSeq) return;
        this.dispatchEvent(
          new CustomEvent('error', {
            detail: { code: 'E_LOTTIE_LOAD', message: err?.message ?? String(err) },
          }),
        );
      }
    }

    update(changed) {
      if (changed.has('source')) {
        this.#loadSource(this.source);
      }
      if (changed.has('progress')) {
        this.#currentProgress = Math.min(1, Math.max(0, this.progress));
        this.#renderFrame();
      }
      if (changed.has('resizeMode')) {
        this.#renderFrame();
      }
      if (changed.has('autoPlay') && this.autoPlay && this.#animation && !this.#playing) {
        this.#startLoop();
      }
    }

    async play() {
      this.#startLoop();
    }

    async pause() {
      this.#stopLoop();
    }

    async reset() {
      this.#stopLoop();
      this.#currentProgress = 0;
      this.#renderFrame();
    }

    async seek(progress) {
      this.#currentProgress = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
      this.#renderFrame();
    }
  }

  customElements.define('bake-lottie-view', LottieViewElement);
}
