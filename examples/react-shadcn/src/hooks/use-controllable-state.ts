import { useCallback, useState } from 'react';

// The value a component owns unless the screen passes `prop`, as Radix's
// useControllableState: `defaultProp` starts it, `onChange` hears every change.
export function useControllableState<T>({
  prop,
  defaultProp,
  onChange,
}: {
  prop?: T;
  defaultProp: T;
  onChange?: (value: T) => void;
}): [T, (value: T) => void] {
  const [own, setOwn] = useState(defaultProp);
  const controlled = prop !== undefined;
  const value = controlled ? (prop as T) : own;
  const set = useCallback(
    (next: T) => {
      if (!controlled) setOwn(next);
      if (next !== value) onChange?.(next);
    },
    [controlled, value, onChange],
  );
  return [value, set];
}
