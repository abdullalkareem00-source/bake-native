import { useState, useEffect, useRef, type PointerEvent } from 'react';
import { Notice } from './Notice';
import { useRect } from './use-rect';
import { prepareArticle, createOrbs, stepOrbs, frame, hitOrb, HEADLINE_TEXT } from '../../src/editorial-model.js';
import { BODY_TEXT } from '../../src/editorial-text.js';

// The React version of examples/pretext's Editorial.tsrx. Until the stage is measured and the
// first animation frame laid the article out, the article is plain CSS text (one column, no
// orbs): it needs no measuring in JS, so it is in the first commit and in the snapshot the build
// bakes, and the screen opens with its text instead of an empty stage. The first Pretext frame
// replaces it.
const STATIC_PARAGRAPHS: string[] = BODY_TEXT.split(/\n\s*\n/).slice(0, 4);

type Stats = {
  fps: number;
  shown: number;
  layout: number;
  layoutMax: number;
  lines: number;
  prepare: number;
  first: number;
};
type Drag = { id: number; index: number; px: number; py: number; ox: number; oy: number; moved: boolean };

// Every frame: move the orbs, cut each 30 px line band around them, and let Pretext fill every
// free slot (layoutNextLine, cursor handed from column to column). React then moves the line
// spans. Drag an orb, tap one to pause it.
export function Editorial() {
  const [view, setView] = useState<any>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState('');
  const st = useRef<any>(null);
  if (!st.current) {
    st.current = {
      article: null,
      orbs: null,
      x: 0,
      y: 0,
      w: 0,
      h: 0,
      drag: null as Drag | null,
      last: 0,
      raf: 0,
      alive: true,
      frames: 0,
      layoutTotal: 0,
      layoutMax: 0,
      windowStart: 0,
      commits: 0,
    };
  }

  useEffect(() => {
    const s = st.current;
    s.alive = true;
    try {
      s.article = prepareArticle();
    } catch (e: any) {
      setError(String(e?.message ?? e));
      return undefined;
    }
    const tick = (now: number) => {
      if (!s.alive) return;
      s.raf = requestAnimationFrame(tick);
      if (!(s.w > 0 && s.h > 0)) return;
      if (!s.orbs) s.orbs = createOrbs(s.w, s.h);
      const dt = s.last ? Math.min((now - s.last) / 1000, 0.05) : 0;
      s.last = now;
      const narrow = s.w < 760;
      stepOrbs(s.orbs, dt, s.w, s.h, narrow, s.drag ? s.drag.index : -1);
      const t0 = performance.now();
      const f = frame(s.article, s.orbs, s.w, s.h);
      const ms = performance.now() - t0;
      s.frames += 1;
      s.layoutTotal += ms;
      if (ms > s.layoutMax) s.layoutMax = ms;
      if (!s.windowStart) s.windowStart = now;
      if (now - s.windowStart >= 500) {
        const secs = (now - s.windowStart) / 1000;
        setStats({
          fps: s.frames / secs,
          shown: s.commits / secs,
          layout: s.layoutTotal / s.frames,
          layoutMax: s.layoutMax,
          lines: f.body.length + f.headline.lines.length,
          prepare: s.article.prepareMs,
          first: s.firstAt,
        });
        s.frames = 0;
        s.commits = 0;
        s.layoutTotal = 0;
        s.layoutMax = 0;
        s.windowStart = now;
      }
      // The Octane app counts from its module's Date.now() (src/boot.js); a React bundle bakes its
      // first screen, where a module may not read the clock, so this counts from the runtime's
      // start (performance.now()).
      if (!s.firstAt) s.firstAt = Math.round(performance.now());
      s.commits += 1;
      setView(f);
    };
    s.raf = requestAnimationFrame(tick);
    return () => {
      s.alive = false;
      cancelAnimationFrame(s.raf);
    };
  }, []);

  const stage = useRect((r) => {
    const s = st.current;
    s.x = r.x;
    s.y = r.y;
    s.w = r.width;
    s.h = r.height;
  });

  const local = (e: PointerEvent<HTMLDivElement>) => {
    const s = st.current;
    return { x: e.clientX - s.x, y: e.clientY - s.y };
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    const s = st.current;
    if (!s.orbs) return;
    const p = local(e);
    const index = hitOrb(s.orbs, p.x, p.y, s.w < 760);
    if (index < 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const o = s.orbs[index];
    s.drag = { id: e.pointerId, index, px: p.x, py: p.y, ox: o.x, oy: o.y, moved: false };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const s = st.current;
    const d = s?.drag;
    if (!d || d.id !== e.pointerId) return;
    const p = local(e);
    if ((p.x - d.px) ** 2 + (p.y - d.py) ** 2 >= 16) d.moved = true;
    s.orbs[d.index].x = d.ox + p.x - d.px;
    s.orbs[d.index].y = d.oy + p.y - d.py;
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const s = st.current;
    const d = s?.drag;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved) s.orbs[d.index].paused = !s.orbs[d.index].paused;
    s.drag = null;
  };

  if (error) return <Notice message={error} />;
  return (
    <div
      className="ed-stage"
      ref={stage.ref}
      onLayout={stage.onLayout}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {!view && (
        <div className="ed-static">
          <p className="ed-static-headline">{HEADLINE_TEXT}</p>
          {STATIC_PARAGRAPHS.map((p) => (
            <p className="ed-static-p" key={p}>
              {p}
            </p>
          ))}
        </div>
      )}
      {view && (
        <>
          {view.orbs.map((o: any) => (
            <div
              className="ed-orb"
              key={o.color}
              style={{
                left: o.x - o.r + 'px',
                top: o.y - o.r + 'px',
                width: o.r * 2 + 'px',
                height: o.r * 2 + 'px',
                borderRadius: o.r + 'px',
                backgroundColor: 'rgba(' + o.color + ', 0.2)',
                boxShadow: '0 0 60px 15px rgba(' + o.color + ', 0.16)',
                opacity: o.paused ? '0.45' : '1',
              }}
            ></div>
          ))}
          {view.headline.lines.map((l: any) => (
            <span
              className="ed-headline"
              key={l.y}
              style={{
                left: view.headline.x + 'px',
                top: view.headline.y + l.y + 'px',
                fontSize: view.headline.size + 'px',
                lineHeight: view.headline.lineHeight + 'px',
              }}
            >
              {l.text}
            </span>
          ))}
          <span className="ed-dropcap" style={{ left: view.dropCap.x + 'px', top: view.dropCap.y + 'px' }}>
            {st.current.article ? st.current.article.dropCap : ''}
          </span>
          {view.quotes.map((q: any) => (
            <div
              className="ed-quote"
              key={q.colIdx}
              style={{ left: q.x + 'px', top: q.y + 'px', width: q.w + 'px', height: q.h + 'px' }}
            ></div>
          ))}
          {view.quoteLines.map((l: any) => (
            <span className="ed-quote-line" key={l.k} style={{ left: l.x + 'px', top: l.y + 'px' }}>
              {l.text}
            </span>
          ))}
          {view.body.map((l: any) => (
            <span className="ed-line" key={l.k} style={{ left: l.x + 'px', top: l.y + 'px' }}>
              {l.text}
            </span>
          ))}
        </>
      )}
      {stats && (
        <div className="hud">
          <p className="hud-main">{stats.shown.toFixed(0) + ' updates/s'}</p>
          <p className="hud-sub">
            {'layout ' +
              stats.layout.toFixed(2) +
              ' ms · max ' +
              stats.layoutMax.toFixed(1) +
              ' · loop ' +
              stats.fps.toFixed(0) +
              '/s'}
          </p>
          <p className="hud-sub">{stats.lines + ' lines · prepare ' + stats.prepare.toFixed(0) + ' ms'}</p>
          <p className="hud-sub">{'first frame ' + stats.first + ' ms after start'}</p>
        </div>
      )}
      <p className="ed-hint">Drag an orb · tap to pause</p>
    </div>
  );
}
