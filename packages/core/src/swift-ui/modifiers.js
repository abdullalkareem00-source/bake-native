// SwiftUI view modifiers, as plain data: `modifiers={[padding({ all: 16 }), glassEffect()]}`.
// Each call returns `{ $type, ...args }`; the native host applies them in order, as SwiftUI
// does (`view.padding(16).glassEffect()`). Names and arguments mirror SwiftUI (and @expo/ui).
// On the web, the subset with a CSS meaning is applied as inline style (see webStyle).

const m = ($type, args) => ({ $type, ...(args ?? {}) });

/** `.padding()`: `{ all }`, `{ horizontal, vertical }` or edges `{ top, leading, bottom, trailing }`. No argument: the system default. */
export const padding = (args) => m('padding', args);
/** `.frame(width:height:)` or `.frame(minWidth:maxWidth:minHeight:maxHeight:alignment:)`. `maxWidth: 'infinity'` fills. */
export const frame = (args) => m('frame', args);
/** `.background(color)`, optionally clipped to `shape` ('capsule' | 'circle' | { roundedRectangle: r }). */
export const background = (color, shape) => m('background', { color, shape });
/** `.foregroundStyle(...)`: a color or the system secondary foreground style. */
export const foregroundStyle = (color) => m('foregroundStyle', { color });
/** `.listRowBackground(color)` on a Form or List row. */
export const listRowBackground = (color) => m('listRowBackground', { color });
/** `.font(.system(size:weight:design:))` or a text style: `font({ textStyle: 'headline' })`. */
export const font = (args) => m('font', args);
/** `.bold()`. */
export const bold = () => m('bold');
/** `.italic()`. */
export const italic = () => m('italic');
/** `.monospacedDigit()`: digits in the current font keep the same width. */
export const monospacedDigit = () => m('monospacedDigit');
/** `.tint(color)`. */
export const tint = (color) => m('tint', { color });
/** `.buttonStyle(...)`: 'automatic' | 'bordered' | 'borderedProminent' | 'borderless' | 'plain' | 'glass' | 'glassProminent'. */
export const buttonStyle = (style) => m('buttonStyle', { style });
/** `.buttonBorderShape(...)`: changes the bordered or glass style's shape. */
export const buttonBorderShape = (shape) => m('buttonBorderShape', { shape });
/** `.controlSize(...)`: 'mini' | 'small' | 'regular' | 'large' | 'extraLarge'. */
export const controlSize = (size) => m('controlSize', { size });
/** `.glassEffect(_:in:)` (iOS 26 / macOS 26 Liquid Glass): `{ glass: { variant: 'regular' | 'clear', interactive, tint }, shape }`. */
export const glassEffect = (args) => m('glassEffect', args);
/** `.cornerRadius(r)`. */
export const cornerRadius = (radius) => m('cornerRadius', { radius });
/** `.clipShape(...)`: 'capsule' | 'circle' | 'rectangle' | { roundedRectangle: r }. */
export const clipShape = (shape) => m('clipShape', { shape });
/** `.contentShape(.rect)`: the whole rectangle answers a press, even with transparent content. */
export const contentShape = (shape) => m('contentShape', { shape });
/** `.opacity(v)`. */
export const opacity = (value) => m('opacity', { value });
/** `.shadow(color:radius:x:y:)`. */
export const shadow = (args) => m('shadow', args);
/** `.disabled(b)`. */
export const disabled = (value = true) => m('disabled', { value });
/** `.pickerStyle(...)`: 'automatic' | 'menu' | 'segmented' | 'wheel' | 'inline' | 'palette'. */
export const pickerStyle = (style) => m('pickerStyle', { style });
/** `.toggleStyle(...)`: 'automatic' | 'switch' | 'button' | 'checkbox' (macOS). */
export const toggleStyle = (style) => m('toggleStyle', { style });
/** `.labelsHidden()`. */
export const labelsHidden = () => m('labelsHidden');
/** `.labelStyle(.iconOnly)`: show the symbol while keeping the accessible label. */
export const labelStyle = (style) => m('labelStyle', { style });
/** `.accessibilityLabel(value)`: the accessible name of an unlabeled view. */
export const accessibilityLabel = (value) => m('accessibilityLabel', { value });
/** `.multilineTextAlignment(...)`: 'leading' | 'center' | 'trailing'. */
export const multilineTextAlignment = (alignment) => m('multilineTextAlignment', { alignment });
/** `.lineLimit(n)`. */
export const lineLimit = (value) => m('lineLimit', { value });
/** `.tag(value)`: identifies a Picker option or a TabView tab. */
export const tag = (value) => m('tag', { value });
/** `.presentationDetents([...])` inside a BottomSheet: 'medium' | 'large' | { fraction } | { height }. */
export const presentationDetents = (detents) => m('presentationDetents', { detents });
/** `.presentationDragIndicator(...)`: 'automatic' | 'visible' | 'hidden'. */
export const presentationDragIndicator = (visibility) => m('presentationDragIndicator', { visibility });
/** `.presentationBackgroundInteraction(...)`: 'automatic' | 'enabled' | 'disabled' | { upThrough: detent }. */
export const presentationBackgroundInteraction = (value) => m('presentationBackgroundInteraction', { value });
/** `.interactiveDismissDisabled(b)`. */
export const interactiveDismissDisabled = (value = true) => m('interactiveDismissDisabled', { value });
/** `.navigationTitle(title)` inside a NavigationStack. */
export const navigationTitle = (title) => m('navigationTitle', { title });
/** `.navigationBarTitleDisplayMode(...)` (iOS): 'automatic' | 'inline' | 'large'. */
export const navigationBarTitleDisplayMode = (mode) => m('navigationBarTitleDisplayMode', { mode });
/**
 * `.toolbarBackground(...)` of a bar ('navigationBar' (default) | 'tabBar' | 'bottomBar' | 'automatic'):
 * 'hidden' (a transparent header), 'visible', 'automatic', or a color.
 */
export const toolbarBackground = (value, bar = 'navigationBar') => m('toolbarBackground', { value, bar });
/** `.toolbarColorScheme(...)` of a bar: 'light' | 'dark' (the bar's title and items). */
export const toolbarColorScheme = (scheme, bar = 'navigationBar') => m('toolbarColorScheme', { scheme, bar });
/** `.toolbar(.hidden, for:)`: 'hidden' | 'visible' | 'automatic' for a bar (hide the header entirely). */
export const toolbarVisibility = (visibility, bar = 'navigationBar') => m('toolbarVisibility', { visibility, bar });
/**
 * `.environment(key, value)`: 'colorScheme' ('light' | 'dark') for the view and everything in it,
 * e.g. a NavigationStack whose transparent header sits on a dark background.
 */
export const environment = (key, value) => m('environment', { key, value });
/** `.ignoresSafeArea()`: content runs under the bars (e.g. a hero image under a transparent header). */
export const ignoresSafeArea = (edges = 'all') => m('ignoresSafeArea', { edges });
/** `.listStyle(...)`: 'automatic' | 'plain' | 'insetGrouped' | 'grouped' | 'inset' | 'sidebar'. */
export const listStyle = (style) => m('listStyle', { style });
/** `.scrollContentBackground(...)`: 'automatic' | 'visible' | 'hidden'. */
export const scrollContentBackground = (visibility) => m('scrollContentBackground', { visibility });

// ---------------------------------------------------------------- web

const px = (v) => (typeof v === 'number' ? v + 'px' : v);
const shapeRadius = (s) =>
  s === 'capsule' || s === 'circle' ? '9999px' : s?.roundedRectangle != null ? px(s.roundedRectangle) : undefined;

/** Inline style for the modifiers that have a CSS meaning (the web fallback). */
export function webStyle(mods) {
  const s = {};
  for (const x of mods ?? []) {
    switch (x.$type) {
      case 'padding':
        if (x.all != null) s.padding = px(x.all);
        else if (x.horizontal != null || x.vertical != null)
          s.padding = `${px(x.vertical ?? 0)} ${px(x.horizontal ?? 0)}`;
        else if (x.top != null || x.bottom != null || x.leading != null || x.trailing != null)
          Object.assign(s, {
            paddingTop: px(x.top ?? 0),
            paddingBottom: px(x.bottom ?? 0),
            paddingLeft: px(x.leading ?? 0),
            paddingRight: px(x.trailing ?? 0),
          });
        else s.padding = '16px';
        break;
      case 'frame':
        if (x.width != null) s.width = px(x.width);
        if (x.height != null) s.height = px(x.height);
        if (x.minWidth != null) s.minWidth = px(x.minWidth);
        if (x.minHeight != null) s.minHeight = px(x.minHeight);
        if (x.maxWidth === 'infinity') {
          s.alignSelf = 'stretch';
          s.width = s.width ?? '100%';
        } else if (x.maxWidth != null) s.maxWidth = px(x.maxWidth);
        if (x.maxHeight === 'infinity') s.flexGrow = 1;
        else if (x.maxHeight != null) s.maxHeight = px(x.maxHeight);
        break;
      case 'background':
        s.background = x.color;
        if (shapeRadius(x.shape)) s.borderRadius = shapeRadius(x.shape);
        break;
      case 'foregroundStyle':
        s.color = x.color === 'secondary' ? 'GrayText' : x.color;
        break;
      case 'listRowBackground':
        s.backgroundColor = x.color;
        break;
      case 'tint':
        s.accentColor = x.color;
        break;
      case 'font':
        if (x.size != null) s.fontSize = px(x.size);
        if (x.weight)
          s.fontWeight =
            {
              ultraLight: 100,
              thin: 200,
              light: 300,
              regular: 400,
              medium: 500,
              semibold: 600,
              bold: 700,
              heavy: 800,
              black: 900,
            }[x.weight] ?? 400;
        if (x.design === 'monospaced') s.fontFamily = 'ui-monospace, monospace';
        if (x.design === 'rounded') s.fontFamily = 'ui-rounded, system-ui';
        if (x.design === 'serif') s.fontFamily = 'ui-serif, serif';
        if (x.textStyle) Object.assign(s, TEXT_STYLES[x.textStyle] ?? {});
        break;
      case 'bold':
        s.fontWeight = 700;
        break;
      case 'italic':
        s.fontStyle = 'italic';
        break;
      case 'monospacedDigit':
        s.fontVariantNumeric = 'tabular-nums';
        break;
      case 'cornerRadius':
        s.borderRadius = px(x.radius);
        s.overflow = 'hidden';
        break;
      case 'clipShape':
        s.borderRadius = shapeRadius(x.shape) ?? '0px';
        s.overflow = 'hidden';
        break;
      case 'opacity':
        s.opacity = x.value;
        break;
      case 'shadow':
        s.boxShadow = `${px(x.x ?? 0)} ${px(x.y ?? 0)} ${px(x.radius ?? 0)} ${x.color ?? 'rgba(0,0,0,0.33)'}`;
        break;
      case 'multilineTextAlignment':
        s.textAlign = { leading: 'left', center: 'center', trailing: 'right' }[x.alignment];
        break;
      case 'glassEffect':
        s.background = 'rgba(255,255,255,0.22)';
        s.backdropFilter = 'blur(18px) saturate(1.6)';
        s.border = '1px solid rgba(255,255,255,0.35)';
        s.borderRadius = shapeRadius(x.shape) ?? '9999px';
        break;
      default:
        break;
    }
  }
  return s;
}

const TEXT_STYLES = {
  largeTitle: { fontSize: '34px', fontWeight: 700 },
  title: { fontSize: '28px', fontWeight: 700 },
  title2: { fontSize: '22px', fontWeight: 700 },
  title3: { fontSize: '20px', fontWeight: 600 },
  headline: { fontSize: '17px', fontWeight: 600 },
  body: { fontSize: '17px' },
  callout: { fontSize: '16px' },
  subheadline: { fontSize: '15px' },
  footnote: { fontSize: '13px' },
  caption: { fontSize: '12px' },
  caption2: { fontSize: '11px' },
};

/** The value of the first modifier of `type`, or undefined. */
export function find(mods, type) {
  return (mods ?? []).find((x) => x.$type === type);
}
