'use client';

import { useState } from 'react';
import { Box, Link2, Monitor, MousePointerClick } from 'lucide-react';

const links = [
  { id: '42', tab: 'files' },
  { id: '84', tab: undefined },
  { id: '7', tab: 'photos' },
];

const pathColor = 'font-semibold text-sky-800 dark:text-sky-300';
const queryColor = 'font-semibold text-violet-800 dark:text-violet-300';

export function LaunchFrameDiagram() {
  const [selected, select] = useState(links[0]!);
  const tab = selected.tab ?? 'messages';

  return (
    <figure className="not-prose my-6 overflow-hidden rounded-xl border border-fd-border bg-fd-card text-sm">
      <figcaption className="border-b border-fd-border px-4 py-3 font-semibold">
        One native snapshot, three different links
      </figcaption>
      <ol className="divide-y divide-fd-border">
        <li className="p-4">
          <div className="flex items-center gap-2 font-medium">
            <Box size={16} aria-hidden /> 1. Build once
          </div>
          <p className="mt-1 text-fd-muted-foreground">
            <code>bake build</code> saves a template for <code>/thread/$id</code> with two places for text.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-fd-border bg-fd-background p-3 font-mono">
            Thread
            <span className={pathColor}>{'{id}'}</span> · <span className={queryColor}>{'{tab}'}</span>
          </div>
        </li>
        <li className="p-4">
          <div className="flex items-center gap-2 font-medium">
            <Link2 size={16} aria-hidden /> 2. Choose a link to open
          </div>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Example deep link">
            {links.map((link) => (
              <button
                key={link.id}
                type="button"
                aria-pressed={selected === link}
                onClick={() => select(link)}
                className="cursor-pointer rounded-lg border border-fd-border bg-fd-background px-3 py-2 font-mono text-xs hover:bg-fd-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-ring aria-pressed:border-fd-primary aria-pressed:ring-1 aria-pressed:ring-fd-primary"
              >
                /thread/<span className={pathColor}>{link.id}</span>
                {link.tab && (
                  <>
                    ?tab=<span className={queryColor}>{link.tab}</span>
                  </>
                )}
              </button>
            ))}
          </div>
        </li>
        <li className="bg-emerald-500/5 p-4" aria-live="polite" aria-atomic="true">
          <div className="flex items-center gap-2 font-medium text-emerald-800 dark:text-emerald-300">
            <Monitor size={16} aria-hidden /> 3. Fill frame 0 before JavaScript
          </div>
          <div className="my-3 rounded-lg border border-fd-border bg-fd-background p-4 text-xl font-semibold">
            Thread <span className={pathColor}>{selected.id}</span> · <span className={queryColor}>{tab}</span>
          </div>
          <p className="text-fd-muted-foreground">
            The path supplies <code className={pathColor}>id</code>.{' '}
            {selected.tab ? 'The query supplies ' : 'The query omits '}
            <code className={queryColor}>tab</code>
            {selected.tab ? '.' : ', so the host uses the default, messages.'}
          </p>
        </li>
        <li className="flex items-start gap-2 p-4 text-fd-muted-foreground">
          <MousePointerClick className="mt-0.5 shrink-0" size={16} aria-hidden />
          <span>
            <strong className="text-fd-foreground">4. JavaScript starts.</strong> It takes over the matching views and
            connects event handlers.
          </span>
        </li>
      </ol>
    </figure>
  );
}
