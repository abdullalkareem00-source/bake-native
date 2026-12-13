// Rule 5 (aot-static-style), passing: literal classes, finite literal sets (ternaries, `&&`,
// concatenations of literal pieces, token maps, arrays / objects of literal tokens, a value
// narrowed to literals by its test), a caller's class passed through, style objects with literal
// keys and dynamic values, and web-only markup (dropped from native bundles).
// expect: (none)
import { useState } from 'octane';

const WEB = import.meta.env.BAKE_TARGET === 'web';
const AT = { home: 'thumb at-home', search: 'thumb at-search' } as const;
const BASE = 'card';
const ROWS = [{ id: 1, on: true, w: 10, express: false }, { id: 2, on: false, w: 20, express: true }];

export function App(props: { class?: string; style?: Record<string, string>; tone: string }) @{
  const [tab, setTab] = useState<'home' | 'search'>('home');
  const tone = props.tone;
  <div class={'screen ' + (props.class ?? '')} style={props.style}>
    <div class="static" />
    <div class={AT[tab]} />
    <div class={BASE} />
    <div class={tab === 'home' ? 'seg seg-on' : 'seg'} />
    <div class={tone === 'warm' || tone === 'cool' ? 'swatch ' + tone : 'swatch'} />
    <div class={['tile', tab === 'home' && 'tile-home']} />
    <div class={{ tile: true, 'tile-on': tab === 'home' }} />
    @for (const r of ROWS; key r.id) {
      <div
        class={'dep' + (r.on ? ' dep-on' : '') + (r.express ? ' dep-express' : '')}
        style={{ width: r.w + 'px', opacity: r.on ? 1 : 0.5 }}
      />
    }
    @if (WEB) {
      <div class={'web-' + tab} style={{ ...props.style, color: 'red' }} />
    }
  </div>
}
