// Rule 4 (aot-template-program): each `@for` below sits in its own `<div class="case">`; the oracle
// test builds this file for a native target and checks that every case the checker reports mounts
// its rows without one `mount-template-run` (and that every unreported case does).
// expect: aot-template-program 29 37 42 47 52 57 62 67 72 77 82
import { useState } from 'octane';

const ROWS = [
  { id: 1, label: 'a', on: true, kids: [1, 2] },
  { id: 2, label: 'b', on: false, kids: [3] },
  { id: 3, label: 'c', on: true, kids: [4] },
  { id: 4, label: 'd', on: false, kids: [5] },
];
const WEB = import.meta.env.BAKE_TARGET === 'web';

function Plain(props: { t: string }) @{
  <p class="tag"><span>{props.t}</span></p>
}

function Pick(props: { t: string; onPick?: () => void }) @{
  <p class="tag" onClick={props.onPick}><span>{props.t}</span></p>
}

export function App() @{
  const [sel, setSel] = useState(0);
  const pick = () => setSel(sel + 1);
  <div class="cases">
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <>
          <div class="row">{r.label}</div>
          <div class="row-2">{r.label}</div>
        </>
      }
    </div>
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <div class="row">@if (r.on) { <b>on</b> }<span>{r.label}</span></div>
      }
    </div>
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <div class="row"><Plain t={r.label} /></div>
      }
    </div>
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <div class="row"><span ref={(e) => e}>{r.label}</span></div>
      }
    </div>
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <div class="row" onPress={pick} onClick={() => setSel(r.id)}><span>{r.label}</span></div>
      }
    </div>
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <div class="row" onClick={r.on ? pick : undefined}><span>{r.label}</span></div>
      }
    </div>
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <Pick t={r.label} />
      }
    </div>
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <div class="row"><span>{r.on && 'on'}</span></div>
      }
    </div>
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <div class="row">@switch (r.id) { @case 1: { <b>one</b> } @default: { <i>other</i> } }</div>
      }
    </div>
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <div class="row">@for (const k of r.kids; key k) { <i>{k}</i> }</div>
      }
    </div>
    <div class="case">
      @for (const r of ROWS; key r.id) {
        <div class="row">@if (WEB) { <a href="#">{r.label}</a> } @else { <span>{r.label}</span> }</div>
      }
    </div>
  </div>
}
