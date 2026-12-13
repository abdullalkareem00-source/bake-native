// Rule 4 (aot-template-program), passing: the fixed form of each failing case, plus rows the
// compiler's compile-time predicate (isTemplateProgramForHost) rejects but the runtime still mounts
// as one `mount-template-run` (inline arrow handlers, calls, casts, style objects, class ternaries).
// The oracle test checks every case here mounts as one run. The last cases are rows of built-in
// views: a `View` or `Text` that only passes its props on is the host element it renders.
// expect: (none)
import { useState } from 'octane';
import { Text, View } from '@bake-native/octane';

const ROWS = [
  { id: 1, label: 'a', on: true, n: 10 },
  { id: 2, label: 'b', on: false, n: 20 },
  { id: 3, label: 'c', on: true, n: 30 },
  { id: 4, label: 'd', on: false, n: 40 },
];
const noop = () => {};

function Plain(props: { t: string }) @{
  <p class="tag"><span>{props.t}</span></p>
}

function Pick(props: { t: string; onPick?: () => void }) @{
  <p class="tag" onClick={props.onPick ?? noop}><span>{props.t}</span></p>
}

export function App() @{
  const [sel, setSel] = useState(0);
  const pick = () => setSel(sel + 1);
  <div class="cases">
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <div class="row" onClick={() => setSel(r.id)}><span onClick={() => setSel(-r.id)}>{r.label}</span></div>
      }
    </div>
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <div class={r.on ? 'row row-on' : 'row'} style={{ width: r.n + 'px' }}><span>{String(r.n)}</span><b>{r.label as string}</b></div>
      }
    </div>
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <Plain t={r.label} />
      }
    </div>
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <Pick t={r.label} onPick={pick} />
      }
    </div>
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <Pick t={r.label} />
      }
    </div>
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <div class="row" onClick={r.on ? pick : noop}><span>{r.on ? 'on' : ''}</span></div>
      }
    </div>
    <div class="case">
      @for (const r of ROWS.filter((x) => x.n > 0); key `k${r.id}`) {
        <div class="row"><span>id {r.id}: {r.label}</span></div>
      } @empty {
        <p>none</p>
      }
    </div>
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <View class={r.on ? 'row row-on' : 'row'} nativeID={'row-' + r.id}><Text class="label" testID="label">{r.label}</Text><View class="bar" style={{ width: r.n + 'px' }} /></View>
      }
    </div>
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <div class="row" onClick={pick}><Text accessibilityLabel={r.label}>{String(r.n)}</Text></div>
      }
    </div>
  </div>
}
