import { useEffect, useRef, useState } from 'octane';
import { Hinge } from './Hinge.native';
import { bindMotion, observeHinge } from './observer';
export { Hinge };

export function useHingeSelector(select) {
  const current = useRef(null);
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
export function bindHinge(ref, write) { return bindMotion(Hinge, ref, write); }
