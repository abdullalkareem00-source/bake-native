// Rule 5 (aot-static-style): class strings built from data, style objects whose keys are only
// known at runtime, style text assembled at runtime.
// expect: aot-static-style 12 15 16 17 18 19 20 21
import { useState } from 'octane';

const CARDS = [{ id: 'a', w: 10 }, { id: 'b', w: 20 }];

export function App(props: { kind: string; extra: Record<string, string> }) @{
  const [tab, setTab] = useState('home');
  const side = tab === 'home' ? 'left' : 'right';
  <div class="screen">
    <div class={'thumb at-' + tab} />
    @for (const c of CARDS; key c.id) {
      <div class="row">
        <div class={`card card-${c.id}`} />
        <div class={['tile', props.kind].join(' ')} />
        <div class={tab === 'home' ? 'chip chip-' + props.kind : 'chip'} />
        <div style={{ ...props.extra, width: c.w + 'px' }} />
        <div style={{ [side]: '4px' }} />
        <div style={'width:' + c.w + 'px'} />
        <div style={`height: ${c.w}px`} />
      </div>
    }
  </div>
}
