import type { Hinge, HingeState } from './Hinge.native';
import type { ViewRef } from '@bake-native/core';

// Subscribe before sampling so a change between mount and the first read is never lost.
export function observeHinge(source: Hinge, receive: (value: HingeState | null) => void) {
  const stop = source.onChange(receive);
  try {
    receive(source.getState());
    return stop;
  } catch (error) {
    stop();
    throw error;
  }
}

export function bindMotion(source: Hinge, ref: { current: ViewRef | null },
  write: (view: ViewRef, state: HingeState | null) => void) {
  return observeHinge(source, value => {
    if (ref.current) write(ref.current, value);
  });
}
