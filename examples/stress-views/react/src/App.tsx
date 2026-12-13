import { memo, useEffect, useState } from 'react';
import { View } from '@bake-native/react';
import {
  COUNTS,
  PER_FRAME,
  R_IN,
  R_OUT,
  cellRefs,
  choose,
  chooseMode,
  commas,
  hud,
  loop,
  marker,
  markerRef,
  onDown,
  onMove,
  onUp,
  pose,
  setSpeed as setLoopSpeed,
  shockwaves,
  startLoop,
} from './stress.js';
import { revealTiles } from '../../src/tiles.js';
import { touchHint } from '../../src/touch.js';
import '../../src/styles.css';

// The React version of examples/stress-views (src/App.tsrx), on the same stylesheet: COUNTS[k]
// rounded tiles, each a real native view (a View), laid out on a grid whose colors draw a
// pixel-art octopus. A plain requestAnimationFrame loop (./stress.js, the Octane app's code) moves
// them by writing each tile's View ref (setTransform), so a frame touches exactly the views that
// moved and no component renders. The HUD renders twice a second.

// Keep previously mounted groups out of reconciliation as the next tiles appear.
const TileBatch = memo(function TileBatch({ group, g }: { group: { id: number }[]; g: typeof loop.g }) {
  const size = g.size;
  const radius = Math.max(1, Math.round(g.size * 0.28));
  return (
    <>
      {group.map((c) => (
        <View
          key={c.id}
          ref={cellRefs[c.id]}
          className="cell"
          style={{
            width: size,
            height: size,
            borderRadius: radius,
            backgroundColor: g.color[c.id],
            transform: pose[c.id],
          }}
        />
      ))}
    </>
  );
});

function Hud() {
  const [h, setH] = useState({ ...hud });
  useEffect(() => startLoop(setH), []);
  return (
    <div className="hud" data-testid="hud">
      <div className="hud-item hud-rate">
        <p className="hud-value" data-testid="fps">
          {h.fps}
        </p>
        <p className="hud-label">{h.label}</p>
      </div>
      <div className="hud-item">
        <p className="hud-value" data-testid="js-ms">
          {h.js}
        </p>
        <p className="hud-label">JS / FRAME</p>
      </div>
      <div className="hud-item">
        <p className="hud-value" data-testid="views-per-frame">
          {h.vpf}
        </p>
        <p className="hud-label">VIEWS / FRAME</p>
      </div>
    </div>
  );
}

export default function App() {
  const [n, setN] = useState(loop.n);
  const [mode, setMode] = useState(loop.mode);
  const [speed, setSpeed] = useState(loop.speed);
  const [shocking, setShocking] = useState(false);
  const [hint, setHint] = useState(touchHint);
  const [visible, setVisible] = useState(1);
  useEffect(() => revealTiles(loop.g.groups, setVisible), []);
  const g = loop.g;
  const groups = mode === 'touch' && !shocking ? g.groups.slice(0, visible) : g.groups;

  // The speed follows the thumb: React's onChange of a range runs while it moves, on native as in
  // React DOM.
  const onSpeed = (e: { currentTarget: { value: string } }) => {
    setLoopSpeed(Number(e.currentTarget.value));
    setSpeed(loop.speed);
  };
  const ring = Math.round(R_OUT * 2);
  const disk = Math.round(R_IN * 1.5);
  return (
    <div className="page">
      <p className="title" data-testid="title">
        {commas(groups.length * groups[0].length) + ' native views'}
      </p>
      <p className="subtitle">Each one moved by a plain JavaScript loop, frame by frame</p>
      <Hud />
      <div
        className="stage"
        data-testid="stage"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={(e) => {
          const next = onUp(e);
          if (next) setHint(next);
        }}
        onPointerCancel={onUp}
      >
        {groups.map((group) => (
          <TileBatch key={group[0].id} group={group} g={g} />
        ))}
        <View
          ref={markerRef}
          className="touch"
          testID="touch"
          style={{ width: ring, height: ring, transform: marker.at, opacity: marker.shown }}
        >
          <div className="touch-ring" style={{ width: ring + 'px', height: ring + 'px' }} />
          <div
            className="touch-disk"
            style={{
              left: R_OUT - disk / 2 + 'px',
              top: R_OUT - disk / 2 + 'px',
              width: disk + 'px',
              height: disk + 'px',
              borderRadius: disk / 2 + 'px',
            }}
          />
          <div className="touch-dot" style={{ left: R_OUT - 5 + 'px', top: R_OUT - 5 + 'px' }} />
        </View>
      </div>
      <p className="hint" data-testid="hint">
        {mode === 'touch' ? hint : PER_FRAME + ' tiles a frame cycle through three formations'}
      </p>
      <div className="controls">
        <div className="row">
          <button
            className={mode === 'touch' ? 'count count-on' : 'count'}
            data-testid="mode-touch"
            onClick={() => {
              if (chooseMode('touch')) {
                setShocking(false);
                setHint(touchHint);
                setMode('touch');
              }
            }}
          >
            Touch
          </button>
          <button
            className={mode === 'auto' ? 'count count-on' : 'count'}
            data-testid="mode-auto"
            onClick={() => {
              if (chooseMode('auto')) {
                setShocking(false);
                setMode('auto');
              }
            }}
          >
            {'Auto · ' + PER_FRAME + '/frame'}
          </button>
          <button
            className={shocking ? 'count count-on' : 'count'}
            data-testid="shockwaves"
            onClick={() => {
              const on = shockwaves();
              setHint(touchHint);
              setMode('touch');
              setShocking(on);
            }}
          >
            Shockwaves
          </button>
        </div>
        {mode === 'auto' && (
          <div className="row">
            <span className="speed-label">{'Speed ' + speed.toFixed(2) + 'x'}</span>
            <input
              className="slider"
              type="range"
              min="0"
              max="3"
              step="0.25"
              value={speed}
              aria-label="Speed"
              data-testid="speed"
              onChange={onSpeed}
            />
          </div>
        )}
        <div className="row">
          {COUNTS.map((count) => (
            <button
              className={count === n ? 'count count-on' : 'count'}
              key={count}
              data-testid={'count-' + count}
              onClick={() => {
                choose(count);
                setHint(touchHint);
                setShocking(false);
                setN(count);
              }}
            >
              {commas(count)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
