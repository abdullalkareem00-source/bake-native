import type { NativeView } from '@bake-native/core';

export interface ButtonAction {
  label: string;
}

/** @role button */
export interface RuntimeButton extends NativeView {
  label?: string;
  onButtonAction(event: ButtonAction): void;
}
