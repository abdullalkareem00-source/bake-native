import { useSyncExternalStore } from 'react';
import type { Transform, ViewRef } from '@bake-native/react';

// What a signal of the Octane original does here: one value that moves the Views holding its refs
// (a View ref write: no render), or a text that re-renders only the `<Live>` showing it.

/** The transform (and opacity) of every View whose `ref` is one of `ref(i)`, written each frame. */
export class Pose {
  private views: (ViewRef | null)[] = [];
  private refs: ((view: ViewRef | null) => void)[] = [];
  /** The ref of the `i`th View this pose moves; the same function on every render. */
  ref(i = 0) {
    return (this.refs[i] ??= (view) => {
      this.views[i] = view;
    });
  }
  set(t: Transform) {
    for (const view of this.views) view?.setTransform(t);
  }
  opacity(o: number) {
    for (const view of this.views) view?.setOpacity(o);
  }
}

/** A text that changes outside a render (a gesture, a frame loop). */
export class Cell<T> {
  private listeners = new Set<() => void>();
  constructor(private value: T) {}
  set(value: T) {
    if (Object.is(value, this.value)) return;
    this.value = value;
    for (const listener of this.listeners) listener();
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  get = () => this.value;
}

/** The current text of `cell`: only this component renders when it changes. */
export function Live({ cell }: { cell: Cell<string> }) {
  return useSyncExternalStore(cell.subscribe, cell.get, cell.get);
}
