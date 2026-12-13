import { useRef, useState } from 'react';
import bundledClip from './clip.mp4';
import poster from './poster.png';
import '../../src/styles.css';

// The React version of examples/video (src/App.tsrx), on the same stylesheet: the built-in
// <video> element on every target, the browser's on the web; natively the core lays it out (size,
// poster, object-fit, border-radius) and the platform player plays it. src/clip.mp4 and
// src/poster.png are copies of the Octane app's (bake build copies media from inside the project
// only).
//
// The web build plays `?src=<url>` when given. A native build plays the host's `src` root prop
// when the host passes one, `asset` (that prop or VITE_VIDEO_SOURCE=asset) plays the bundled 12 s
// clip, else VITE_VIDEO_SOURCE when the build set it, else the sample below.
const WEB = import.meta.env.BAKE_TARGET === 'web';
const SAMPLE = 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.' + (WEB ? 'webm' : 'mp4');
// `src` is the root component's parameter (the host's prop, right after the first commit; the
// first screen is baked without it).
function sourceOf(src: string | undefined) {
  if (WEB) return new URLSearchParams(globalThis.location?.search ?? '').get('src') || SAMPLE;
  return (src ?? import.meta.env.VITE_VIDEO_SOURCE) === 'asset'
    ? bundledClip
    : (src ?? (import.meta.env.VITE_VIDEO_SOURCE || SAMPLE));
}

const FITS = ['contain', 'cover', 'fill'] as const;
type Fit = (typeof FITS)[number];

export default function App({ src = undefined }: { src?: string }) {
  const source = sourceOf(src);
  const player = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [fit, setFit] = useState<Fit>('contain');
  const [info, setInfo] = useState('loading…');
  const [time, setTime] = useState(0);
  const [log, setLog] = useState<{ id: number; line: string }[]>([]);
  // The media events in the order they arrived (repeated timeupdates once).
  const [events, setEvents] = useState<string[]>([]);
  // timeupdate as JS receives it: how many, and the shortest gap between two.
  const last = useRef(0);
  const [updates, setUpdates] = useState({ n: 0, min: 0 });

  // Each line has its own key: the same text can repeat (play() twice).
  const note = (line: string) => {
    setLog((l) => [...l.slice(-4), { id: (l.at(-1)?.id ?? 0) + 1, line }]);
    console.log('video note ' + line);
  };
  const seen = (type: string) => {
    setEvents((e) => (e.at(-1) === type ? e : [...e.slice(-11), type]));
    console.log('video event ' + type);
  };
  const run = (name: string, p: Promise<void>) =>
    p.then(
      () => note(name + ' ok'),
      (e) => note(name + ' failed: ' + (e.code ?? e.name ?? '') + ' ' + e.message),
    );

  return (
    <div className="page">
      <h1 className="title">Video</h1>
      <video
        ref={player}
        className="player"
        style={{ objectFit: fit }}
        src={source}
        poster={poster}
        muted={muted}
        playsInline
        preload="auto"
        aria-label="Sample video"
        data-testid="video"
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          setInfo(v.videoWidth + '×' + v.videoHeight + ', ' + v.duration.toFixed(1) + ' s');
          seen('loadedmetadata');
          console.log(
            'video load ' + JSON.stringify({ duration: v.duration, width: v.videoWidth, height: v.videoHeight }),
          );
        }}
        onPlay={() => {
          setPlaying(true);
          seen('play');
        }}
        onPause={() => {
          setPlaying(false);
          seen('pause');
        }}
        onTimeUpdate={(e) => {
          const now = Date.now();
          const gap = last.current ? now - last.current : 0;
          last.current = now;
          setUpdates((u) => ({ n: u.n + 1, min: gap && (!u.min || gap < u.min) ? gap : u.min }));
          setTime(e.currentTarget.currentTime);
          seen('timeupdate');
          console.log(
            'video timeupdate ' + e.currentTarget.currentTime.toFixed(3) + ' ' + e.currentTarget.duration.toFixed(3),
          );
        }}
        onEnded={() => {
          seen('ended');
          note('ended');
          console.log('video end');
        }}
        onError={(e) => {
          seen('error');
          note('error ' + (e.currentTarget.error?.code ?? ''));
        }}
      />
      <p className="info" data-testid="info">
        {info}
      </p>
      <p className="time" data-testid="time">
        {time.toFixed(2) + ' s'}
      </p>
      <p className="time" data-testid="updates">
        {'updates ' + updates.n + ', min gap ' + updates.min + ' ms'}
      </p>
      <p className="time" data-testid="events">
        {events.join(' ')}
      </p>
      <div className="row">
        <button
          data-testid="toggle"
          onClick={() => (playing ? player.current!.pause() : run('play', player.current!.play()))}
        >
          {playing ? 'Pause' : 'Play'}
        </button>
        <button data-testid="play" onClick={() => run('play', player.current!.play())}>
          play()
        </button>
        <button
          data-testid="pause"
          onClick={() => {
            player.current!.pause();
            note('pause ok');
          }}
        >
          pause()
        </button>
        <button
          data-testid="seek"
          onClick={() => {
            player.current!.currentTime = 1;
            note('seek ok');
          }}
        >
          currentTime = 1
        </button>
      </div>
      <div className="row">
        <button data-testid="mute" onClick={() => setMuted(!muted)}>
          {muted ? 'Unmute' : 'Mute'}
        </button>
        <button data-testid="fit" onClick={() => setFit(FITS[(FITS.indexOf(fit) + 1) % FITS.length])}>
          {'fit: ' + fit}
        </button>
      </div>
      <ul className="log" data-testid="log">
        {log.map((entry) => (
          <li key={entry.id}>{entry.line}</li>
        ))}
      </ul>
    </div>
  );
}
