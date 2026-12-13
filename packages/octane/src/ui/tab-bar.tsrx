import { NativeTabBar } from './native-tab-bar.tsrx';
import { CssTabBar } from './css-tab-bar.tsrx';

// @bake-native/octane/ui's TabBar: the platform bar (native-tab-bar.tsrx) where the platform has a tab bar (iOS, macOS, Android), and
// one CSS bar on the web and Windows (Windows has no native tab bar), so both draw the same pixels.
// The choice is made at module level on BAKE_TARGET: the Windows bundle does not contain
// NativeTabBar or its <bake-tabbar> (native-tab-bar.tsrx is dropped when nothing uses it), and a
// native bundle does not contain the CSS bar (css-tab-bar.tsrx) or ui.css.
// A module of its own, free of side effects at build (build.ts PURE_MODULES): an app that does
// not render a TabBar does not bundle it.

const CSS = import.meta.env.BAKE_TARGET === 'web' || import.meta.env.BAKE_TARGET === 'windows';

export const TabBar = CSS ? CssTabBar : NativeTabBar;
