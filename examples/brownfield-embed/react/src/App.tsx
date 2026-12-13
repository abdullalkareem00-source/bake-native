import { useEffect, useRef, useState } from 'react';
import { host, NativeModuleRegistry } from '@bake-native/react';
import '../../src/styles.css';

// The React section the Brownfield app's React tab places in the middle of its native order screen
// (UIKit on iOS, Android Views on Android): the live delivery card of examples/brownfield-embed
// (src/App.tsrx), on the same stylesheet. The host drives it both ways: native -> JS with the host
// event `speed` ('standard' | 'express', the native segmented control), JS -> native with the
// screen's own module, native.OrderScreen.setTip(dollars) and .setDropOff(atDoor), called from
// handlers only (the build-time bake has no native modules, and on the web there is none).
//
// Only the order screen: a React build always bakes its first screen, and the bake has no native
// module to tell the home screen's steps chart from this card, so one bundle draws one card.
// Each call is guarded with `hasNative('OrderScreen')`, which keeps the module optional for the
// boot check (manifest.json `requires.optionalNativeModules`) and for the shell's generated
// `BakeNativeBundleModules.root(...)`.

/** The change cue, React side: the same phases as the Octane card's (see its App.tsrx). */
const HEADLINE = { '': 'headline', pop: 'headline pop', hold: 'headline hold' } as const;

function usePulse(): [keyof typeof HEADLINE, () => void] {
  const [phase, setPhase] = useState<keyof typeof HEADLINE>('');
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const fire = () => {
    timers.current.forEach(clearTimeout);
    setPhase('pop');
    timers.current = [setTimeout(() => setPhase('hold'), 150), setTimeout(() => setPhase(''), 300)];
  };
  return [phase, fire];
}

function useNote(ms = 1500): [boolean, () => void] {
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = () => {
    clearTimeout(timer.current);
    setOn(true);
    timer.current = setTimeout(() => setOn(false), ms);
  };
  return [on, show];
}

const STEPS = ['Packed', 'Shipped', 'On the way', 'Delivered'];
const SPEEDS = {
  standard: { eta: '2:40 PM', away: '38 min away', step: 2 },
  express: { eta: '1:55 PM', away: '12 min away', step: 2 },
};
const TIPS = [0, 2, 5];

export default function App() {
  const [speed, setSpeed] = useState<keyof typeof SPEEDS>('standard');
  const [door, setDoor] = useState(true);
  const [tip, setTip] = useState(0);
  const [pulse, firePulse] = usePulse();
  const [fromNative, showFromNative] = useNote();
  const [sent, showSent] = useNote();
  useEffect(
    () =>
      host.on('speed', (s: unknown) => {
        setSpeed(s === 'express' ? 'express' : 'standard');
        firePulse();
        showFromNative();
      }),
    [],
  );
  const s = SPEEDS[speed];

  return (
    <div className="page">
      <section className="card" aria-label="Live delivery">
        <div className="top">
          <p className="eyebrow">Live delivery · drawn by React</p>
          <p className={fromNative ? 'from on' : 'from'} aria-hidden={fromNative ? 'false' : 'true'}>
            Updated from native
          </p>
        </div>
        <div className={HEADLINE[pulse]}>
          <p className="big">{'Arriving ' + s.eta}</p>
          <p className="muted">{s.away}</p>
        </div>
        <div className="steps" role="list">
          {STEPS.map((name, i) => (
            <div key={name} className={i <= s.step ? 'step done' : 'step'} role="listitem">
              <div className="dot" />
              <p className="step-label">{name}</p>
            </div>
          ))}
        </div>
        <div className="courier">
          <div className="avatar">
            <p className="initials">MK</p>
          </div>
          <div className="who">
            <p className="name">Min-jun K.</p>
            <p className="muted">{speed === 'express' ? 'Express courier · e-bike' : 'Courier · van'}</p>
          </div>
        </div>
        <button
          className={door ? 'option on' : 'option'}
          aria-pressed={door ? 'true' : 'false'}
          onClick={() => {
            setDoor(!door);
            const orderScreen = NativeModuleRegistry.get<{ setDropOff(atDoor: boolean): void }>('OrderScreen');
            if (orderScreen) {
              orderScreen.setDropOff(!door);
              showSent();
            }
          }}
        >
          <p className="option-label">Leave at the door</p>
          <p className="option-state">{door ? 'On' : 'Off'}</p>
        </button>
        <div className="tips" role="group" aria-label="Tip">
          {TIPS.map((t) => (
            <button
              key={t}
              className={t === tip ? 'tip on' : 'tip'}
              aria-pressed={t === tip ? 'true' : 'false'}
              onClick={() => {
                setTip(t);
                const orderScreen = NativeModuleRegistry.get<{ setTip(dollars: number): void }>('OrderScreen');
                if (orderScreen) {
                  orderScreen.setTip(t);
                  showSent();
                }
              }}
            >
              {t === 0 ? 'No tip' : '$' + t}
            </button>
          ))}
        </div>
        <p className={sent ? 'hint sent' : 'hint'} role="status">
          {sent ? '↑ Sent to native' : 'The tip and drop-off update your order above'}
        </p>
      </section>
    </div>
  );
}
