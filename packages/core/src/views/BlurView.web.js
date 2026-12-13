// Web implementation of the BlurView native view (packages/core/src/views/BlurView.native.ts).
// Applies CSS backdrop-filter blur and a translucent material tint over behind-element content.

const DEFAULTS = /* @__PURE__ */ Object.freeze({
  intensity: 50,
  tint: 'default',
});

const TINT_BACKGROUNDS = {
  light: 'rgba(255, 255, 255, 0.55)',
  dark: 'rgba(24, 24, 28, 0.55)',
  default: 'rgba(255, 255, 255, 0.25)',
  systemMaterial: 'rgba(242, 242, 247, 0.65)',
  systemThinMaterial: 'rgba(242, 242, 247, 0.45)',
  systemUltraThinMaterial: 'rgba(242, 242, 247, 0.25)',
};

export function defineBlurViewElement() {
  if (typeof customElements === 'undefined' || customElements.get('bake-blur-view')) return;

  class BlurViewElement extends HTMLElement {
    #props = { ...DEFAULTS };
    #queued = false;
    #changed = new Set(Object.keys(DEFAULTS));

    get intensity() {
      return this.#props.intensity;
    }
    set intensity(value) {
      this.#set('intensity', value ?? DEFAULTS.intensity);
    }

    get tint() {
      return this.#props.tint;
    }
    set tint(value) {
      this.#set('tint', value ?? DEFAULTS.tint);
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
      this.flush();
    }

    update() {
      const clamped = Math.min(100, Math.max(0, Number.isFinite(this.intensity) ? this.intensity : 50));
      const radiusPx = ((clamped / 100) * 30).toFixed(2);
      const filter = `blur(${radiusPx}px)`;
      this.style.backdropFilter = filter;
      this.style.webkitBackdropFilter = filter;
      this.style.backgroundColor = TINT_BACKGROUNDS[this.tint] ?? TINT_BACKGROUNDS.default;
    }
  }

  customElements.define('bake-blur-view', BlurViewElement);
}
