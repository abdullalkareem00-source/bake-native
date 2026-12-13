// The three `resumable` values (docs/content/docs/concepts/resumability.mdx) as one looping
// launch, side by side: when the baked screen appears, when the app's JavaScript starts, and
// what starts it. Pure CSS keyframes, so it renders on the server; with reduced motion each
// phone shows its final state.

type Mode = 'frame' | 'interaction' | 'eager';

const MODES: { mode: Mode; value: string; badge: string; tone: string; note: string }[] = [
  {
    mode: 'frame',
    value: 'true',
    badge: 'default',
    tone: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/15',
    note: 'Baked screen first, then the app starts by itself. A tap before then starts it at once.',
  },
  {
    mode: 'interaction',
    value: "'interaction'",
    badge: 'smallest start',
    tone: 'text-sky-700 dark:text-sky-300 bg-sky-500/15',
    note: 'Baked screen waits until the first tap, typing or scroll. The build fails if a screen has none.',
  },
  {
    mode: 'eager',
    value: 'false',
    badge: 'no boot shell',
    tone: 'text-amber-700 dark:text-amber-300 bg-amber-500/15',
    note: 'The whole app loads before the screen appears. Set automatically with bake: false.',
  },
];

// One 5 s loop. Percentages: the baked screen appears at 8%; `true` starts at 20%, the tap
// lands at 52% for 'interaction', and `false` shows its first frame at 44%.
const CSS = `
@keyframes rm-bake { 0%, 8% { opacity: 0 } 10%, 100% { opacity: 1 } }
@keyframes rm-bake-eager { 0%, 44% { opacity: 0 } 46%, 100% { opacity: 1 } }
@keyframes rm-load { 0% { width: 0 } 44%, 100% { width: 100% } }
@keyframes rm-loading { 0%, 44% { opacity: 1 } 46%, 100% { opacity: 0 } }
@keyframes rm-run-frame { 0%, 20% { opacity: 0 } 22%, 100% { opacity: 1 } }
@keyframes rm-run-interaction { 0%, 54% { opacity: 0 } 56%, 100% { opacity: 1 } }
@keyframes rm-run-eager { 0%, 44% { opacity: 0 } 46%, 100% { opacity: 1 } }
@keyframes rm-wait-frame { 0%, 8% { opacity: 0 } 10%, 20% { opacity: 1 } 22%, 100% { opacity: 0 } }
@keyframes rm-wait-interaction { 0%, 8% { opacity: 0 } 10%, 54% { opacity: 1 } 56%, 100% { opacity: 0 } }
@keyframes rm-ball-frame {
  0%, 22% { transform: translateY(0) } 31% { transform: translateY(-34px) } 40% { transform: translateY(0) }
  49% { transform: translateY(-34px) } 58% { transform: translateY(0) } 67% { transform: translateY(-34px) }
  76% { transform: translateY(0) } 85% { transform: translateY(-34px) } 94%, 100% { transform: translateY(0) }
}
@keyframes rm-ball-interaction {
  0%, 56% { transform: translateY(0) } 65% { transform: translateY(-34px) } 74% { transform: translateY(0) }
  83% { transform: translateY(-34px) } 92%, 100% { transform: translateY(0) }
}
@keyframes rm-ball-eager {
  0%, 46% { transform: translateY(0) } 55% { transform: translateY(-34px) } 64% { transform: translateY(0) }
  73% { transform: translateY(-34px) } 82% { transform: translateY(0) } 91% { transform: translateY(-34px) }
  100% { transform: translateY(0) }
}
@keyframes rm-tap {
  0%, 46% { opacity: 0; transform: scale(0.4) } 50% { opacity: 0.9; transform: scale(1) }
  56% { opacity: 0; transform: scale(1.8) } 100% { opacity: 0; transform: scale(1.8) }
}
@keyframes rm-press { 0%, 50% { filter: none } 52% { filter: brightness(1.35) } 56%, 100% { filter: none } }
@keyframes rm-clock { 0% { width: 0 } 100% { width: 100% } }
.rm-anim { animation-duration: 5s; animation-iteration-count: infinite; animation-timing-function: linear; }
.rm-bake-frame, .rm-bake-interaction { animation-name: rm-bake; }
.rm-bake-eager { animation-name: rm-bake-eager; }
.rm-load-eager { animation-name: rm-load; }
.rm-loading-eager, .rm-wait-eager { animation-name: rm-loading; }
.rm-run-frame { animation-name: rm-run-frame; }
.rm-run-interaction { animation-name: rm-run-interaction; }
.rm-run-eager { animation-name: rm-run-eager; }
.rm-wait-frame { animation-name: rm-wait-frame; }
.rm-wait-interaction { animation-name: rm-wait-interaction; }
.rm-ball-frame { animation-name: rm-ball-frame; animation-timing-function: ease-in-out; }
.rm-ball-interaction { animation-name: rm-ball-interaction; animation-timing-function: ease-in-out; }
.rm-ball-eager { animation-name: rm-ball-eager; animation-timing-function: ease-in-out; }
.rm-tap-interaction { animation-name: rm-tap; }
.rm-press-interaction { animation-name: rm-press; }
.rm-clock { animation-name: rm-clock; }
@media (prefers-reduced-motion: reduce) {
  .rm-anim { animation: none !important; }
  .rm-bake-frame, .rm-bake-interaction, .rm-bake-eager, .rm-run-frame, .rm-run-interaction, .rm-run-eager { opacity: 1; }
  .rm-wait-frame, .rm-wait-interaction, .rm-wait-eager, .rm-loading-eager, .rm-tap-interaction { opacity: 0; }
  .rm-clock { width: 100%; }
}
`;

function Phone({ mode }: { mode: Mode }) {
  const a = (name: string) => `rm-anim rm-${name}-${mode}`;
  return (
    <div className="relative mx-auto h-[220px] w-[128px] overflow-hidden rounded-[22px] border-2 border-fd-border bg-fd-background">
      {mode === 'eager' && (
        <div className={`${a('loading')} absolute inset-x-4 top-[104px] h-1.5 overflow-hidden rounded-full bg-fd-secondary`}>
          <div className={`${a('load')} h-full bg-amber-500`} />
        </div>
      )}
      <div className={`${a('bake')} absolute inset-0 opacity-0`}>
        <div className="mx-3 mt-5 h-2 w-14 rounded bg-fd-muted-foreground/40" />
        <div className="relative mx-auto mt-[58px] h-[34px] w-5">
          <div className={`${a('ball')} absolute bottom-0 h-5 w-5 rounded-full bg-sky-500`} />
        </div>
        <div className="mx-auto mt-1 h-0.5 w-16 rounded bg-fd-border" />
        <div
          className={`${a('press')} relative mx-auto mt-6 flex h-7 w-20 items-center justify-center rounded-md bg-fd-primary text-[10px] font-semibold text-fd-primary-foreground`}
        >
          Start
          {mode === 'interaction' && (
            <span className={`${a('tap')} absolute -top-1 right-1 h-6 w-6 rounded-full bg-sky-400/70 opacity-0`} />
          )}
        </div>
      </div>
      <div className="absolute inset-x-2 bottom-3 h-6 text-center text-[9.5px] font-semibold">
        <span className={`${a('wait')} absolute inset-0 flex items-center justify-center rounded-full bg-amber-500/15 leading-none text-amber-700 opacity-0 dark:text-amber-300`}>
          {mode === 'eager' ? 'Loading the whole app' : 'Baked · JS not started'}
        </span>
        <span className={`${a('run')} absolute inset-0 flex items-center justify-center rounded-full bg-emerald-500/15 leading-none text-emerald-700 opacity-0 dark:text-emerald-300`}>
          JS running
        </span>
      </div>
    </div>
  );
}

export function ResumableModesDiagram() {
  return (
    <div className="not-prose my-6 rounded-xl border border-fd-border bg-fd-card p-4">
      <style>{CSS}</style>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-fd-foreground">
          <code>resumable</code> in bake.config.ts
        </span>
        <span className="text-xs text-fd-muted-foreground">Same launch, three settings</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {MODES.map(({ mode, value, badge, tone, note }) => (
          <figure key={mode} className="space-y-2">
            <div className="flex items-center justify-between gap-1">
              <code className="text-xs font-semibold text-fd-foreground">{value}</code>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${tone}`}>{badge}</span>
            </div>
            <Phone mode={mode} />
            <figcaption className="text-[11px] leading-snug text-fd-muted-foreground">{note}</figcaption>
          </figure>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 text-[10px] text-fd-muted-foreground">
        <span>launch</span>
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-fd-secondary">
          <div className="rm-anim rm-clock h-full bg-fd-muted-foreground/60" />
        </div>
        <span>time</span>
      </div>
    </div>
  );
}
