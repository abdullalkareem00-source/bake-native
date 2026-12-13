import { lazy, Suspense } from 'react';

const data = [
  { month: 'January', desktop: 186, mobile: 80 },
  { month: 'February', desktop: 305, mobile: 200 },
  { month: 'March', desktop: 237, mobile: 120 },
  { month: 'April', desktop: 73, mobile: 190 },
  { month: 'May', desktop: 209, mobile: 130 },
  { month: 'June', desktop: 214, mobile: 140 },
];
const labels = { desktop: 'Desktop', mobile: 'Mobile' };

// Native targets: recharts reads `window` and `document`, and chart.tsx writes a <style>, so
// the same data is drawn with boxes, in the same colors (Tailwind's `bg-chart-*`).
function NativeBars() {
  const max = Math.max(...data.flatMap((d) => [d.desktop, d.mobile]));
  return (
    <div data-slot="chart" className="flex w-full flex-col gap-3 text-xs">
      <div
        role="img"
        aria-label="Desktop and mobile visitors, January to June"
        className="flex h-[200px] items-end gap-2 border-b border-border/50"
      >
        {data.map((d) => (
          <div key={d.month} className="flex h-full flex-1 items-end justify-center gap-1">
            <div className="w-full rounded-t-sm bg-chart-2" style={{ height: `${(d.desktop / max) * 100}%` }} />
            <div className="w-full rounded-t-sm bg-chart-4" style={{ height: `${(d.mobile / max) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="flex gap-2 text-muted-foreground">
        {data.map((d) => (
          <span key={d.month} className="flex-1 text-center">
            {d.month.slice(0, 3)}
          </span>
        ))}
      </div>
      <div className="flex items-center justify-center gap-4">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-[2px] bg-chart-2" />
          {labels.desktop}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-[2px] bg-chart-4" />
          {labels.mobile}
        </span>
      </div>
    </div>
  );
}

// Loaded only on the web: recharts and d3 read `Intl` when they load, which Hermes on Android
// does not have.
const Bars = import.meta.env.BAKE_TARGET === 'web' ? lazy(() => import('./chart-recharts')) : NativeBars;

export function ChartDemo() {
  return (
    <Suspense fallback={<NativeBars />}>
      <Bars />
    </Suspense>
  );
}
