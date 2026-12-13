import { gaugeElementBase } from "./generated/GaugeElementBase.js";
export function defineGaugeElement() {
  if (!customElements.get('bake-gauge')) customElements.define('bake-gauge', class extends gaugeElementBase(HTMLElement) {});
}
