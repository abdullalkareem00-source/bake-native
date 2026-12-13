import { useRef } from 'octane';

// @bake-native/octane/ui's Slider on web and Windows (ui/slider.tsrx picks it): a CSS track and thumb
// driven by pointer events. A module of its own, free of side effects at build (build.ts
// PURE_MODULES), so bundles for targets without raw pointer input do not contain it.

const WEB = import.meta.env.BAKE_TARGET === 'web';
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** `value` snapped to `step` from `min`, inside [min, max]. */
export function snap(value, min, max, step) {
  const v = clamp(value, min, max);
  if (!step || step <= 0) return v;
  const n = Math.round((v - min) / step);
  return clamp(Number((min + n * step).toFixed(10)), min, max);
}

/** A slider from `min` (0) to `max` (1) in `step`s (any value when absent). Controlled: `value` + `onValueChange(value)`. */
export function CssSlider(props) @{
  const min = props.min ?? 0;
  const max = props.max ?? 1;
  const value = clamp(props.value ?? min, min, max);
  const frac = max > min ? (value - min) / (max - min) : 0;
  // The track's document-space box: onLayout on native, measured on press on the web.
  const box = useRef({ x: 0, width: 0 });
  const at = (e) => {
    if (WEB) {
      const r = e.currentTarget.getBoundingClientRect();
      box.current = { x: r.left + window.scrollX, width: r.width };
    }
    const { x, width } = box.current;
    if (!(width > 0)) return;
    const next = snap(min + ((e.pageX - x) / width) * (max - min), min, max, props.step);
    if (next !== value) props.onValueChange?.(next);
  };
  <div
    class={cls('bake-ui-slider', props.disabled ? 'bake-ui-disabled' : '')}
    role="slider"
    aria-disabled={props.disabled ? 'true' : 'false'}
    data-testid={props.testID}
    onLayout={(e) => {
      box.current = { x: e.x, width: e.width };
    }}
    onPointerDown={(e) => {
      if (props.disabled) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      at(e);
    }}
    onPointerMove={(e) => {
      if (!props.disabled && e.buttons) at(e);
    }}
  >
    <div class="bake-ui-slider-track"></div>
    <div class="bake-ui-slider-fill" style={{ width: frac * 100 + '%' }}></div>
    <div class="bake-ui-slider-thumb" style={{ left: frac * 100 + '%' }}></div>
  </div>
}

const cls = (...names) => names.filter(Boolean).join(' ');
