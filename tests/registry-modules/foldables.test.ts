import { expect, test, vi } from 'vitest';
import { arrangementLayout, flatGeometry, flatSystem, paneStyle, payload } from '../../registry/modules/arrangement-view/layout.portable.ts';
import { bindMotion, observeHinge } from '../../registry/modules/hinge/observer.ts';
import type { Hinge, HingeState } from '../../registry/modules/hinge/Hinge.native.ts';
import type { ViewRef } from '@bake-native/core';

test('compact panes keep their native slot and do not intercept touches', () => {
  const single = flatGeometry(flatSystem(599, 440), {});
  expect(single.secondary).toBeNull();
  expect(paneStyle(null, true)).toMatchObject({ display: 'flex', opacity: 0, width: 0, height: 0, pointerEvents: 'none' });
  expect(arrangementLayout(single)).toEqual({ axis: null, isOverlapping: false, secondaryVisible: false, hingeSplit: false });
});

test('logical edges respect direction, explicit axis and the 600 point threshold', () => {
  const wide = flatSystem(600, 400);
  expect(flatGeometry(wide, {}, true).primary).toEqual({ x: 300, y: 0, width: 300, height: 400 });
  expect(flatGeometry(wide, { primaryEdge: 'trailing' }, true).primary.x).toBe(0);
  expect(flatGeometry(wide, { axes: 'vertical' }).secondary).toBeNull();
  const stack = flatGeometry(flatSystem(480, 801), { primaryEdge: 'bottom' });
  expect(stack.primary.y).toBe(400.5);
  expect(arrangementLayout(stack)).toMatchObject({ axis: 'vertical', hingeSplit: false });
});

test('folded, flat and overlapping layouts are distinct even when both panes are visible', () => {
  const system = flatSystem(840, 500);
  const overlay = flatGeometry(system, { arrangement: 'overlay' });
  expect(arrangementLayout(overlay)).toEqual({ axis: null, isOverlapping: true, secondaryVisible: true, hingeSplit: false });
  const split = flatGeometry(system, {});
  expect(arrangementLayout(split).hingeSplit).toBe(false);
  expect(arrangementLayout({ ...split, hingeSplit: true })).toMatchObject({ axis: 'horizontal', hingeSplit: true });
  expect(payload({}).hingeGap).toBe(24);
  for (const hingeGap of [-1, NaN, Infinity]) expect(() => payload({ hingeGap })).toThrow(RangeError);
});

test('full-container and pre-layout panes use 100% sizing while split panes keep pixel frames', () => {
  const initial = flatSystem();
  const initialOverlay = flatGeometry(initial, { arrangement: 'overlay' });
  expect(paneStyle(initialOverlay.primary, true, initial)).toMatchObject({
    left: 0, top: 0, width: '100%', height: '100%', opacity: 1,
  });
  const measured = flatSystem(840, 500);
  const measuredOverlay = flatGeometry(measured, { arrangement: 'overlay' });
  expect(paneStyle(measuredOverlay.primary, true, measured)).toMatchObject({
    left: 0, top: 0, width: '100%', height: '100%', opacity: 1,
  });
  const split = flatGeometry(measured, {});
  expect(paneStyle(split.primary, true, measured)).toMatchObject({
    left: 0, top: 0, width: 420, height: 500, opacity: 1,
  });
  expect(paneStyle(null, true, measured)).toMatchObject({
    width: 0, height: 0, opacity: 0, pointerEvents: 'none',
  });
});

function hingeSource() {
  let listener: ((state: HingeState | null) => void) | undefined;
  const stop = vi.fn(() => { listener = undefined; });
  const source: Hinge = {
    isAvailable: () => true,
    getState: () => {
      expect(listener).toBeDefined();
      return null;
    },
    onChange(emit) { listener = emit; return stop; },
  };
  return { source, stop, emit: (state: HingeState | null) => listener?.(state) };
}

test('a direct binding subscribes first, tracks the current ref and stops on unmount', () => {
  const { source, emit, stop } = hingeSource();
  const ref: { current: ViewRef | null } = { current: null };
  const write = vi.fn();
  const unsubscribe = bindMotion(source, ref, write);
  expect(write).not.toHaveBeenCalled();
  ref.current = {} as ViewRef;
  const reading = { angle: 90, status: 'partiallyOpen' } as const;
  emit(reading);
  expect(write).toHaveBeenCalledWith(ref.current, reading);
  unsubscribe();
  emit(null);
  expect(write).toHaveBeenCalledTimes(1);
  expect(stop).toHaveBeenCalledOnce();
});

test('a failed initial read releases the subscription', () => {
  const { source, stop } = hingeSource();
  source.getState = () => { throw new Error('no host'); };
  expect(() => observeHinge(source, vi.fn())).toThrow('no host');
  expect(stop).toHaveBeenCalledOnce();
});
