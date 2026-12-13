// @radix-ui/react-slider on native targets: the published slider (pointer capture on the pressed
// element, the keys, the thumbs in a collection), with these differences.
// - No hidden form input per thumb (form-control.js): the published "bubble" <input> reads
//   `window.HTMLInputElement.prototype` and dispatches an `Event`, and the root looks for its
//   <form> with `closest()`. Native targets submit no forms: `name` and `form` throw.
// - The thumb's wrapper combines `left: calc(P% + getThumbInBoundsOffset(w, P, dir))` and
//   `translateX(-50%)` into the algebraically identical percentage transform on the thumb itself
//   (`left: P%` + `translateX(-P%)`, and the matching sign for `right`/`top`/`bottom`), so baked
//   frame 0 places every thumb inside the track bounds without waiting for a post-commit layout
//   read (`offsetWidth`) or `requestAnimationFrame`. The root still sets
//   `--radix-slider-thumb-transform`.
import * as React from 'react';
import { composeEventHandlers } from '@radix-ui/primitive';
import { useComposedRefs } from '@radix-ui/react-compose-refs';
import { createContextScope } from '@radix-ui/react-context';
import { useControllableState } from '@radix-ui/react-use-controllable-state';
import { useDirection } from '@radix-ui/react-direction';
import { Primitive } from '@radix-ui/react-primitive';
import { createCollection } from '@radix-ui/react-collection';
import { jsx } from 'react/jsx-runtime';
import { rejectFormProps } from './form-control.js';

const PAGE_KEYS = ['PageUp', 'PageDown'];
const ARROW_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const BACK_KEYS = {
  'from-left': ['Home', 'PageDown', 'ArrowDown', 'ArrowLeft'],
  'from-right': ['Home', 'PageDown', 'ArrowDown', 'ArrowRight'],
  'from-bottom': ['Home', 'PageDown', 'ArrowDown', 'ArrowLeft'],
  'from-top': ['Home', 'PageDown', 'ArrowUp', 'ArrowLeft'],
};
const THUMB_TRANSFORM = { horizontal: 'translateX(-50%)', vertical: 'translateY(50%)' };

const SLIDER_NAME = 'Slider';
const [Collection, useCollection, createCollectionScope] = createCollection(SLIDER_NAME);
const [createSliderContext, createSliderScope] = createContextScope(SLIDER_NAME, [createCollectionScope]);
const [SliderProvider, useSliderContext] = createSliderContext(SLIDER_NAME);

export const Slider = React.forwardRef(function Slider(props, forwardedRef) {
  rejectFormProps(SLIDER_NAME, props, ['name', 'form']);
  const {
    min = 0,
    max = 100,
    step = 1,
    orientation = 'horizontal',
    disabled = false,
    minStepsBetweenThumbs = 0,
    preserveThumbOrder = false,
    defaultValue = [min],
    value,
    onValueChange = () => {},
    onValueCommit = () => {},
    inverted = false,
    ...sliderProps
  } = props;
  const thumbRefs = React.useRef(new Set());
  const valueIndexToChangeRef = React.useRef(0);
  const isKeyboardInteractionRef = React.useRef(false);
  const isHorizontal = orientation === 'horizontal';
  const SliderOrientation = isHorizontal ? SliderHorizontal : SliderVertical;
  const [values = [], setValues] = useControllableState({
    prop: value,
    defaultProp: defaultValue,
    onChange: (next) => {
      const thumbs = [...thumbRefs.current];
      thumbs[valueIndexToChangeRef.current]?.focus({
        preventScroll: true,
        focusVisible: isKeyboardInteractionRef.current,
      });
      isKeyboardInteractionRef.current = false;
      onValueChange(next);
    },
  });
  const valuesBeforeSlideStartRef = React.useRef(values);
  // Render-1 fallback index so `.baked` frame 0 places thumbs at their initial percentages
  // instead of hiding them with `display: none` until ref/collection mount (`viewsCreatedOnAdopt == 0`).
  const claimedThumbCountRef = React.useRef(0);
  const claimThumbIndex = React.useCallback(() => claimedThumbCountRef.current++, []);

  function handleSlideStart(next) {
    updateValues(next, getClosestValueIndex(values, next));
  }
  function handleSlideMove(next) {
    updateValues(next, valueIndexToChangeRef.current);
  }
  function handleSlideEnd() {
    if (String(values) !== String(valuesBeforeSlideStartRef.current)) onValueCommit(values);
  }
  function updateValues(requested, atIndex, { commit } = { commit: false }) {
    const decimalCount = getDecimalCount(step);
    const snapToStep = roundValue(Math.round((requested - min) / step) * step + min, decimalCount);
    const nextValue = clamp(snapToStep, [min, max]);
    const minStepsDistance = minStepsBetweenThumbs * step;
    setValues((prevValues = []) => {
      const constrained = preserveThumbOrder
        ? clamp(nextValue, [
            prevValues[atIndex - 1] === undefined ? min : prevValues[atIndex - 1] + minStepsDistance,
            prevValues[atIndex + 1] === undefined ? max : prevValues[atIndex + 1] - minStepsDistance,
          ])
        : nextValue;
      const nextValues = getNextSortedValues(prevValues, constrained, atIndex);
      if (!hasMinStepsBetweenValues(nextValues, minStepsDistance)) return prevValues;
      valueIndexToChangeRef.current = preserveThumbOrder ? atIndex : nextValues.indexOf(constrained);
      const hasChanged = String(nextValues) !== String(prevValues);
      if (hasChanged && commit) onValueCommit(nextValues);
      return hasChanged ? nextValues : prevValues;
    });
  }

  return jsx(SliderProvider, {
    scope: props.__scopeSlider,
    disabled,
    min,
    max,
    valueIndexToChangeRef,
    thumbs: thumbRefs.current,
    values,
    orientation,
    claimThumbIndex,
    children: jsx(Collection.Provider, {
      scope: props.__scopeSlider,
      children: jsx(Collection.Slot, {
        scope: props.__scopeSlider,
        children: jsx(SliderOrientation, {
          'aria-disabled': disabled,
          'data-disabled': disabled ? '' : undefined,
          ...sliderProps,
          ref: forwardedRef,
          onPointerDown: composeEventHandlers(sliderProps.onPointerDown, () => {
            if (!disabled) {
              valuesBeforeSlideStartRef.current = values;
              isKeyboardInteractionRef.current = false;
            }
          }),
          min,
          max,
          inverted,
          onSlideStart: disabled ? undefined : handleSlideStart,
          onSlideMove: disabled ? undefined : handleSlideMove,
          onSlideEnd: disabled ? undefined : handleSlideEnd,
          onHomeKeyDown: () => {
            if (disabled) return;
            isKeyboardInteractionRef.current = true;
            updateValues(min, 0, { commit: true });
          },
          onEndKeyDown: () => {
            if (disabled) return;
            isKeyboardInteractionRef.current = true;
            updateValues(max, values.length - 1, { commit: true });
          },
          onStepKeyDown: ({ event, direction }) => {
            if (disabled) return;
            isKeyboardInteractionRef.current = true;
            const isSkipKey = PAGE_KEYS.includes(event.key) || (event.shiftKey && ARROW_KEYS.includes(event.key));
            const atIndex = valueIndexToChangeRef.current;
            const next = getNextStepValue(values[atIndex], { min, step, direction, multiplier: isSkipKey ? 10 : 1 });
            updateValues(next, atIndex, { commit: true });
          },
        }),
      }),
    }),
  });
});

const [SliderOrientationProvider, useSliderOrientationContext] = createSliderContext(SLIDER_NAME, {
  startEdge: 'left',
  endEdge: 'right',
  size: 'width',
  direction: 1,
});

const SliderHorizontal = React.forwardRef(function SliderHorizontal(props, forwardedRef) {
  const { min, max, dir, inverted, onSlideStart, onSlideMove, onSlideEnd, onStepKeyDown, ...sliderProps } = props;
  const sliderRef = React.useRef(null);
  const composedRefs = useComposedRefs(forwardedRef, sliderRef);
  const rectRef = React.useRef(undefined);
  const direction = useDirection(dir);
  const isLTR = direction === 'ltr';
  const isSlidingFromLeft = (isLTR && !inverted) || (!isLTR && inverted);
  function getValueFromPointer(position) {
    const rect = rectRef.current || sliderRef.current.getBoundingClientRect();
    rectRef.current = rect;
    return linearScale([0, rect.width], isSlidingFromLeft ? [min, max] : [max, min])(position - rect.left);
  }
  return jsx(SliderOrientationProvider, {
    scope: props.__scopeSlider,
    startEdge: isSlidingFromLeft ? 'left' : 'right',
    endEdge: isSlidingFromLeft ? 'right' : 'left',
    direction: isSlidingFromLeft ? 1 : -1,
    size: 'width',
    children: jsx(SliderImpl, {
      dir: direction,
      'data-orientation': 'horizontal',
      ...sliderProps,
      ref: composedRefs,
      style: { ...sliderProps.style, '--radix-slider-thumb-transform': THUMB_TRANSFORM.horizontal },
      onSlideStart: (event) => onSlideStart?.(getValueFromPointer(event.clientX)),
      onSlideMove: (event) => onSlideMove?.(getValueFromPointer(event.clientX)),
      onSlideEnd: () => {
        rectRef.current = undefined;
        onSlideEnd?.();
      },
      onStepKeyDown: (event) => {
        const isBackKey = BACK_KEYS[isSlidingFromLeft ? 'from-left' : 'from-right'].includes(event.key);
        onStepKeyDown?.({ event, direction: isBackKey ? -1 : 1 });
      },
    }),
  });
});

const SliderVertical = React.forwardRef(function SliderVertical(props, forwardedRef) {
  const { min, max, inverted, onSlideStart, onSlideMove, onSlideEnd, onStepKeyDown, ...sliderProps } = props;
  const sliderRef = React.useRef(null);
  const ref = useComposedRefs(forwardedRef, sliderRef);
  const rectRef = React.useRef(undefined);
  const isSlidingFromBottom = !inverted;
  function getValueFromPointer(position) {
    const rect = rectRef.current || sliderRef.current.getBoundingClientRect();
    rectRef.current = rect;
    return linearScale([0, rect.height], isSlidingFromBottom ? [max, min] : [min, max])(position - rect.top);
  }
  return jsx(SliderOrientationProvider, {
    scope: props.__scopeSlider,
    startEdge: isSlidingFromBottom ? 'bottom' : 'top',
    endEdge: isSlidingFromBottom ? 'top' : 'bottom',
    size: 'height',
    direction: isSlidingFromBottom ? 1 : -1,
    children: jsx(SliderImpl, {
      'data-orientation': 'vertical',
      ...sliderProps,
      ref,
      style: { ...sliderProps.style, '--radix-slider-thumb-transform': THUMB_TRANSFORM.vertical },
      onSlideStart: (event) => onSlideStart?.(getValueFromPointer(event.clientY)),
      onSlideMove: (event) => onSlideMove?.(getValueFromPointer(event.clientY)),
      onSlideEnd: () => {
        rectRef.current = undefined;
        onSlideEnd?.();
      },
      onStepKeyDown: (event) => {
        const isBackKey = BACK_KEYS[isSlidingFromBottom ? 'from-bottom' : 'from-top'].includes(event.key);
        onStepKeyDown?.({ event, direction: isBackKey ? -1 : 1 });
      },
    }),
  });
});

const SliderImpl = React.forwardRef(function SliderImpl(props, forwardedRef) {
  const {
    __scopeSlider,
    onSlideStart,
    onSlideMove,
    onSlideEnd,
    onHomeKeyDown,
    onEndKeyDown,
    onStepKeyDown,
    ...sliderProps
  } = props;
  const context = useSliderContext(SLIDER_NAME, __scopeSlider);
  return jsx(Primitive.span, {
    ...sliderProps,
    ref: forwardedRef,
    onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
      if (event.key === 'Home') {
        onHomeKeyDown(event);
        event.preventDefault();
      } else if (event.key === 'End') {
        onEndKeyDown(event);
        event.preventDefault();
      } else if (PAGE_KEYS.concat(ARROW_KEYS).includes(event.key)) {
        onStepKeyDown(event);
        event.preventDefault();
      }
    }),
    onPointerDown: composeEventHandlers(props.onPointerDown, (event) => {
      const target = event.target;
      target.setPointerCapture(event.pointerId);
      event.preventDefault();
      if (context.thumbs.has(target)) target.focus({ preventScroll: true, focusVisible: false });
      else onSlideStart(event);
    }),
    onPointerMove: composeEventHandlers(props.onPointerMove, (event) => {
      if (event.target.hasPointerCapture(event.pointerId)) onSlideMove(event);
    }),
    onPointerUp: composeEventHandlers(props.onPointerUp, (event) => {
      const target = event.target;
      if (target.hasPointerCapture(event.pointerId)) {
        target.releasePointerCapture(event.pointerId);
        onSlideEnd(event);
      }
    }),
  });
});

const TRACK_NAME = 'SliderTrack';
export const SliderTrack = React.forwardRef(function SliderTrack(props, forwardedRef) {
  const { __scopeSlider, ...trackProps } = props;
  const context = useSliderContext(TRACK_NAME, __scopeSlider);
  return jsx(Primitive.span, {
    'data-disabled': context.disabled ? '' : undefined,
    'data-orientation': context.orientation,
    ...trackProps,
    ref: forwardedRef,
  });
});

const RANGE_NAME = 'SliderRange';
export const SliderRange = React.forwardRef(function SliderRange(props, forwardedRef) {
  const { __scopeSlider, ...rangeProps } = props;
  const context = useSliderContext(RANGE_NAME, __scopeSlider);
  const orientation = useSliderOrientationContext(RANGE_NAME, __scopeSlider);
  const percentages = context.values.map((v) => convertValueToPercentage(v, context.min, context.max));
  const offsetStart = context.values.length > 1 ? Math.min(...percentages) : 0;
  const offsetEnd = 100 - Math.max(...percentages);
  return jsx(Primitive.span, {
    'data-orientation': context.orientation,
    'data-disabled': context.disabled ? '' : undefined,
    ...rangeProps,
    ref: forwardedRef,
    style: {
      ...props.style,
      [orientation.startEdge]: cssNumber(offsetStart) + '%',
      [orientation.endEdge]: cssNumber(offsetEnd) + '%',
    },
  });
});

/** Percentage transform combining `-50%` centering and Radix's in-bounds thumb offset. */
function thumbTransform(startEdge, percent) {
  const p = cssNumber(percent);
  const neg = cssNumber(-percent);
  switch (startEdge) {
    case 'left':
      return `translateX(${neg}%)`;
    case 'right':
      return `translateX(${p}%)`;
    case 'top':
      return `translateY(${neg}%)`;
    case 'bottom':
      return `translateY(${p}%)`;
    default:
      return `translateX(${neg}%)`;
  }
}

const THUMB_NAME = 'SliderThumb';
export const SliderThumb = React.forwardRef(function SliderThumb(props, forwardedRef) {
  rejectFormProps(THUMB_NAME, props, ['name']);
  const { __scopeSlider, ...thumbProps } = props;
  const context = useSliderContext(THUMB_NAME, __scopeSlider);
  const orientation = useSliderOrientationContext(THUMB_NAME, __scopeSlider);
  const getItems = useCollection(__scopeSlider);
  const [thumb, setThumb] = React.useState(null);
  const composedRefs = useComposedRefs(forwardedRef, setThumb);
  const [initialIndex] = React.useState(() => context.claimThumbIndex?.() ?? -1);
  const foundIndex = React.useMemo(
    () => (thumb ? getItems().findIndex((item) => item.ref.current === thumb) : -1),
    [getItems, thumb],
  );
  const index = foundIndex >= 0 ? foundIndex : initialIndex;
  const value = context.values[index];
  const percent = value === undefined ? 0 : convertValueToPercentage(value, context.min, context.max);
  React.useEffect(() => {
    if (!thumb) return;
    context.thumbs.add(thumb);
    return () => {
      context.thumbs.delete(thumb);
    };
  }, [thumb, context.thumbs]);
  const label = getLabel(index, context.values.length);
  // Primitive.span: its style is checked when it is created (computed edges).
  return jsx(Primitive.span, {
    style: {
      transform: thumbTransform(orientation.startEdge, percent),
      position: 'absolute',
      [orientation.startEdge]: cssNumber(percent) + '%',
    },
    children: jsx(Collection.ItemSlot, {
      scope: __scopeSlider,
      children: jsx(Primitive.span, {
        role: 'slider',
        'aria-label': props['aria-label'] || label,
        'aria-valuemin': context.min,
        'aria-valuenow': value,
        'aria-valuemax': context.max,
        'aria-orientation': context.orientation,
        'data-orientation': context.orientation,
        'data-disabled': context.disabled ? '' : undefined,
        tabIndex: context.disabled ? undefined : 0,
        ...thumbProps,
        ref: composedRefs,
        style: value === undefined ? { display: 'none' } : props.style,
        onFocus: composeEventHandlers(props.onFocus, () => {
          context.valueIndexToChangeRef.current = index;
        }),
      }),
    }),
  });
});

/** A number as CSS writes it: no exponent (checked-host.js reads plain decimals). */
const cssNumber = (n) => (Math.abs(n) < 1e-6 ? 0 : n);

const clamp = (value, [lo, hi]) => Math.min(hi, Math.max(lo, value));

function getNextSortedValues(prevValues = [], nextValue, atIndex) {
  const nextValues = [...prevValues];
  nextValues[atIndex] = nextValue;
  return nextValues.sort((a, b) => a - b);
}

function convertValueToPercentage(value, min, max) {
  return clamp((100 / (max - min)) * (value - min), [0, 100]);
}

function getLabel(index, totalValues) {
  if (totalValues > 2) return `Value ${index + 1} of ${totalValues}`;
  if (totalValues === 2) return ['Minimum', 'Maximum'][index];
  return undefined;
}

function getClosestValueIndex(values, nextValue) {
  if (values.length === 1) return 0;
  const distances = values.map((v) => Math.abs(v - nextValue));
  return distances.indexOf(Math.min(...distances));
}

function hasMinStepsBetweenValues(values, minStepsBetweenValues) {
  if (minStepsBetweenValues <= 0) return true;
  const steps = values.slice(0, -1).map((v, i) => values[i + 1] - v);
  return Math.min(...steps) >= minStepsBetweenValues;
}

function linearScale(input, output) {
  return (value) => {
    if (input[0] === input[1] || output[0] === output[1]) return output[0];
    const ratio = (output[1] - output[0]) / (input[1] - input[0]);
    return output[0] + ratio * (value - input[0]);
  };
}

function getDecimalCount(value) {
  if (!Number.isFinite(value)) return 0;
  const str = value.toString();
  if (str.includes('e')) {
    const [coefficient, exponent] = str.split('e');
    return Math.max(0, (coefficient.split('.')[1] || '').length - Number(exponent));
  }
  return (str.split('.')[1] || '').length;
}

function roundValue(value, decimalCount) {
  const rounder = Math.pow(10, decimalCount);
  return Math.round(value * rounder) / rounder;
}

function getNextStepValue(value, { min, step, direction, multiplier }) {
  const decimalCount = getDecimalCount(step);
  const stepsFromMin = (value - min) / step;
  const nearestSteps = Math.round(stepsFromMin);
  const isAligned = roundValue(nearestSteps * step + min, decimalCount) === roundValue(value, decimalCount);
  const nextSteps = isAligned
    ? nearestSteps + multiplier * direction
    : direction > 0
      ? Math.ceil(stepsFromMin)
      : Math.floor(stepsFromMin);
  return roundValue(nextSteps * step + min, decimalCount);
}

export { SliderRange as Range, Slider as Root, SliderThumb as Thumb, SliderTrack as Track, createSliderScope };
