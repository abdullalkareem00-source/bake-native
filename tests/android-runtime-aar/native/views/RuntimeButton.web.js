import { runtimeButtonElementBase } from './generated/RuntimeButtonElementBase.js';

export function defineRuntimeButtonElement() {
  if (customElements.get('bake-runtime-button')) return;
  class RuntimeButtonElement extends runtimeButtonElementBase(HTMLElement) {
    button = document.createElement('button');

    connectedCallback() {
      this.button.onclick = () => this.emitButtonAction({ label: this.label ?? '' });
      this.replaceChildren(this.button);
      super.connectedCallback();
    }

    update() {
      this.button.textContent = this.label ?? '';
    }
  }
  customElements.define('bake-runtime-button', RuntimeButtonElement);
}
