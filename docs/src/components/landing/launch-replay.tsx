'use client';

import { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { landingBenchmarks } from '@/lib/landing-benchmarks';

/**
 * Replays measured Norrow cold launches from process birth on physical hardware
 * (auto-synced from benchmarks/results/latest.json -> docs/src/data/benchmarks.json).
 *
 *  cold: JS-first without a baked snapshot (React Native Fabric). Blank until JS mounts every view.
 *  warm: pre-baked frame.baked commits first, then Hermes adopts those exact views with 0 views created.
 */
const { cold: COLD, warm: WARM, endMs: END_MS } = landingBenchmarks.launchReplay;
const SLOWDOWN = 20;

type Phase = 'idle' | 'playing' | 'done';

export function LaunchReplay() {
  const [t, setT] = useState(0);
  const [phase, setPhase] = useState<Phase>('idle');
  const root = useRef<HTMLDivElement>(null);
  const raf = useRef(0);

  function play() {
    cancelAnimationFrame(raf.current);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setT(END_MS);
      setPhase('done');
      return;
    }
    setPhase('playing');
    const start = performance.now();
    const tick = (now: number) => {
      const next = Math.min((now - start) / SLOWDOWN, END_MS);
      setT(next);
      if (next < END_MS) raf.current = requestAnimationFrame(tick);
      else setPhase('done');
    };
    raf.current = requestAnimationFrame(tick);
  }

  // Start once, the first time the replay scrolls into view.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          play();
        }
      },
      { threshold: 0.45 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf.current);
    };
  }, []);

  const coldShown = t >= COLD.firstContentMs;
  const warmShown = t >= WARM.firstContentMs;
  const warmLive = t >= WARM.hydratedMs;

  return (
    <div className="lp-replay" ref={root}>
      <div className="lp-replay-bar">
        <div className="lp-replay-clock" aria-live="off">
          <span className="lp-replay-ms">{t.toFixed(1)}</span>
          <span className="lp-replay-unit">ms after launch</span>
        </div>
        <button type="button" className="lp-btn lp-btn-secondary lp-btn-sm" onClick={play}>
          {phase === 'idle' ? (
            <Play strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <RotateCcw strokeWidth={1.75} aria-hidden="true" />
          )}
          {phase === 'idle' ? 'Play' : 'Replay'}
          <span className="lp-replay-speed">{SLOWDOWN}× slower</span>
        </button>
      </div>

      <div className="lp-replay-grid">
        <Lane
          title="Without a snapshot"
          subtitle="Blank until JS has booted and created every native view."
          shown={coldShown}
          live={coldShown}
          status={
            coldShown
              ? `Mounted · ${COLD.createdViews} views created`
              : t > 0
                ? 'Booting JS runtime, mounting views…'
                : 'Not launched yet'
          }
          marks={[{ at: COLD.firstContentMs, label: `${COLD.firstContentMs.toFixed(1)} ms on screen` }]}
          t={t}
        />
        <Lane
          accent
          title="With the first-screen snapshot"
          subtitle="The snapshot (.baked) is drawn before any JS. Hermes then adopts those views."
          shown={warmShown}
          live={warmLive}
          status={
            warmLive
              ? `Adopted · ${WARM.createdViews} views created · ${WARM.matchedViews} views matched`
              : warmShown
                ? 'Snapshot drawn · no JS yet'
                : 'Not launched yet'
          }
          marks={[
            { at: WARM.firstContentMs, label: `${WARM.firstContentMs.toFixed(1)} ms on screen` },
            { at: WARM.hydratedMs, label: `${WARM.hydratedMs.toFixed(1)} ms JS ready` },
          ]}
          t={t}
        />
      </div>
    </div>
  );
}

function Lane(props: {
  title: string;
  subtitle: string;
  shown: boolean;
  live: boolean;
  status: string;
  marks: { at: number; label: string }[];
  t: number;
  accent?: boolean;
}) {
  const progress = (props.t / END_MS) * 100;
  return (
    <figure className={`lp-lane-card lp-card${props.accent ? ' lp-lane-accent' : ''}`}>
      <div className="lp-phone lp-phone-sm" data-state={props.shown ? (props.live ? 'live' : 'frame') : 'blank'}>
        <div className="lp-phone-screen">
          <div className="lp-replay-screen" aria-hidden="true">
            <div className="lp-replay-screen-title">Daily activity</div>
            <div className="lp-replay-screen-card">
              <strong>6,240</strong>Steps today
            </div>
            <div className="lp-replay-screen-card">Daily goal · 8,000</div>
          </div>
          <span className="lp-phone-chip">{props.live ? 'interactive' : props.shown ? 'frame' : ''}</span>
        </div>
      </div>
      <figcaption className="lp-lane-text">
        <h3 className="lp-h3">{props.title}</h3>
        <p className="lp-caption">{props.subtitle}</p>
        <div className="lp-track" aria-hidden="true">
          <div className="lp-track-fill" style={{ width: `${progress}%` }} />
          {props.marks.map((m) => (
            <span
              key={m.label}
              className="lp-track-mark"
              data-hit={props.t >= m.at}
              style={{ left: `${(m.at / END_MS) * 100}%` }}
            />
          ))}
        </div>
        <ul className="lp-track-legend">
          {props.marks.map((m) => (
            <li key={m.label} data-hit={props.t >= m.at}>
              {m.label}
            </li>
          ))}
        </ul>
        <p className="lp-lane-status" data-live={props.live}>
          {props.status}
        </p>
      </figcaption>
    </figure>
  );
}
