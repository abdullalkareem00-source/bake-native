import { useEffect, useRef, useState } from 'react';
import { Hinge, type HingeState } from './Hinge.native';
import { bindMotion, observeHinge } from './observer';
export { Hinge };
export type { HingeStatus, HingeState } from './Hinge.native';

export function useHingeSelector<T>(select: (value: HingeState | null) => T): T {
  const current = useRef<HingeState | null>(null);
  const selector = useRef(select);
  selector.current = select;
  const [, refresh] = useState(0);
  useEffect(() => observeHinge(Hinge, value => {
    const before = selector.current(current.current);
    current.current = value;
    if (!Object.is(before, selector.current(value))) refresh(n => n + 1);
  }), []);
  return select(current.current);
}

export function useHinge() { return useHingeSelector(value => value); }

/** Call from an effect. Writes straight to the Signal Engine view ref without a component render. */
export function bindHinge(ref: Parameters<typeof bindMotion>[1], write: Parameters<typeof bindMotion>[2]) {
  return bindMotion(Hinge, ref, write);
}
