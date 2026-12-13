// The web implementation of the Swatch view (native/views/Swatch.view.json): a custom element on
// the generated base. It paints its fill, reports what it drew (`paint`) and inverts it on
// `flash()`, as the AppKit / UIKit implementation (apple/SwatchView.swift) does.
import { swatchElementBase } from './generated/SwatchElementBase.js';

export function defineSwatchElement() {
  if (customElements.get('bake-swatch')) return;
  class SwatchElement extends swatchElementBase(HTMLElement) {
    update() {
      this.style.background = this.color;
      this.style.borderRadius = '8px';
      this.style.width = `${this.side}px`;
      this.style.height = `${this.side}px`;
      this.emitPaint({ color: this.color, side: this.side });
    }

    async flash() {
      this.style.filter = 'invert(1)';
      setTimeout(() => {
        this.style.filter = '';
      }, 300);
    }
  }
  customElements.define('bake-swatch', SwatchElement);
}
