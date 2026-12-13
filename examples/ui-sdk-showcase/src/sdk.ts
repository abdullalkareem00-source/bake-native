// A small Octane adapter for @ui-sdk/core: each slot's attributes become props and its `press`
// becomes onClick (the framework attaches the events, as @ui-sdk/react does). No element goes to
// the core: its `ref` / bind path needs MutationObserver and DOM element APIs that native targets
// do not have. State, ARIA attributes, presses, keyed items (tabs,
// segmented control) and the meter's formatting all run without them.
import { attrs, keep, present, press } from '@ui-sdk/core/renderer';

type Instance = { subscribe: (listener: () => void) => () => void; part: (slot: string, props?: any) => any };

/** Keeps the instances awake and calls `changed` whenever one of them changes (from a
 *  component's effect: hooks stay in .tsrx files). Returns the cleanup. */
export function watch(instances: Instance[], changed: () => void) {
  const stops = instances.map((i) => {
    keep(i);
    return i.subscribe(changed);
  });
  return () => stops.forEach((stop) => stop());
}

/** One part, as the props a host element takes: ARIA attributes, its state and a press handler. */
export function part(instance: Instance, slot: string, props?: any) {
  const p = instance.part(slot, props);
  const a = attrs(p, props);
  return {
    role: a.role as string | undefined,
    id: a.id as string | undefined,
    aria: a,
    present: present(p, props),
    onPress: press(p, props) ?? (() => {}),
  };
}
