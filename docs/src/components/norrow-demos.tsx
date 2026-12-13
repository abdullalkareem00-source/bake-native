'use client';

import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { landingBenchmarks, type LandingNorrowDemo } from '@/lib/landing-benchmarks';
import { TeaserVideo } from './teaser-video';

const demos = landingBenchmarks.norrowDemos;

export function NorrowDemos({ variant = 'docs' }: { variant?: 'hero' | 'docs' }) {
  const [selected, select] = useState<LandingNorrowDemo | undefined>(demos[0]);
  const [replayKey, setReplayKey] = useState(0);
  if (!selected) return null;

  if (variant === 'hero') {
    return (
      <div className="lp-stage-frame">
        <div className="lp-stage-bar">
          <div className="lp-stage-tabs" role="group" aria-label="Norrow launch scenarios">
            {demos.map((demo) => {
              const active = selected.video === demo.video;
              return (
                <button key={demo.video} type="button" aria-pressed={active} onClick={() => select(demo)}>
                  {demo.shortLabel}
                </button>
              );
            })}
          </div>
          <div className="lp-stage-right">
            <button
              type="button"
              className="lp-stage-replay"
              onClick={() => setReplayKey((n) => n + 1)}
              aria-label="Replay cold start recording"
            >
              <RotateCcw size={12} strokeWidth={2} aria-hidden="true" />
              <span>Replay</span>
            </button>
          </div>
        </div>
        <div className="lp-stage-media">
          <TeaserVideo key={`${selected.video}-${replayKey}`} video={selected.video} />
        </div>
        <details className="lp-stage-caption">
          <summary>
            <span>{landingBenchmarks.indexedStartup.device} · Headline in {selected.headlineMsDisplay}</span>
            <span>Test details</span>
          </summary>
          <p>{selected.caption}</p>
        </details>
      </div>
    );
  }

  return (
    <>
      <div className="lp-norrow-tabs" role="group" aria-label="Norrow launch demos">
        {demos.map((demo) => {
          const active = selected.video === demo.video;
          return (
            <button key={demo.video} type="button" aria-pressed={active} onClick={() => select(demo)}>
              {demo.label}
            </button>
          );
        })}
      </div>
      <TeaserVideo key={selected.video} video={selected.video} caption={selected.caption} />
    </>
  );
}
