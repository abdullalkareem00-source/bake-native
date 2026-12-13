import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { TapGestureRecognizer, Text, useSafeAreaInsets, View, type ViewRef } from 'nitro-ui-renderer';
import { animate, makeBall, move, steps } from './motion.js';

type Ball = ReturnType<typeof makeBall> & { view: ViewRef | null };

const Circle = memo(function Circle({ ball }: { ball: Ball }) {
  return (
    <View
      ref={(view) => {
        ball.view = view;
      }}
      layout={{ position: 'absolute', left: 0, top: 0, width: ball.size, height: ball.size }}
      style={{ background: ball.color, cornerRadius: ball.size / 2 }}
    />
  );
});

function Control({ delta, change }: { delta: number; change: (n: number) => void }) {
  const gestures = useMemo(() => {
    const tap = new TapGestureRecognizer();
    tap.onTap = () => change(delta);
    return [tap];
  }, [delta, change]);
  return (
    <Text
      color="#ffffff"
      fontSize={14}
      layout={{ paddingHorizontal: 10, paddingVertical: 6 }}
      style={{ background: '#20272b', cornerRadius: 4 }}
      gestureRecognizers={gestures}
    >
      {delta < 0 ? '−' + -delta : '+' + delta}
    </Text>
  );
}

function translate(ball: Ball, x: number, y: number) {
  ball.view?.setTranslation(x, y, 0);
}

export function App() {
  const insets = useSafeAreaInsets();
  const stage = useRef<ViewRef>(null);
  const [balls, setBalls] = useState<Ball[]>(() =>
    Array.from({ length: 100 }, (_, i) => ({ ...makeBall(i), view: null })),
  );
  const current = useRef(balls);
  const rate = useRef<(n: number) => void>(() => {});
  useEffect(() => {
    current.current = balls;
  }, [balls]);
  useEffect(() => {
    let width = 0,
      height = 0,
      refresh = true;
    return animate(
      (seconds: number) => {
        if (refresh || !width || !height) {
          const rect = stage.current?.getFrameInWindow();
          if (rect) {
            width = rect.width;
            height = rect.height;
          }
          refresh = false;
        }
        move(current.current, width, height, seconds, translate);
      },
      (fps: number) => {
        rate.current(fps);
        refresh = true;
      },
    );
  }, []);
  const change = (delta: number) =>
    setBalls((old) => {
      const count = Math.max(0, old.length + delta);
      const next = old.slice(0, count);
      while (next.length < count) next.push({ ...makeBall(next.length), view: null });
      return next;
    });
  return (
    <View layout={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom }} style={{ background: '#0b0e10' }}>
      <View ref={stage} layout={{ flex: 1, overflow: 'hidden' }}>
        {balls.map((ball) => (
          <Circle key={ball.id} ball={ball} />
        ))}
        <Rate report={rate} />
      </View>
      <View
        layout={{ height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
        style={{ background: '#14191d' }}
      >
        <Control delta={steps[0]} change={change} />
        <Control delta={steps[1]} change={change} />
        <Text color="#ffffff" fontSize={16} layout={{ minWidth: 44 }} textAlign="center">
          {String(balls.length)}
        </Text>
        <Control delta={steps[2]} change={change} />
        <Control delta={steps[3]} change={change} />
      </View>
    </View>
  );
}

function Rate({ report }: { report: { current: (n: number) => void } }) {
  const [rate, setRate] = useState<number | null>(null);
  useEffect(() => {
    report.current = setRate;
    return () => {
      report.current = () => {};
    };
  }, [report]);
  return (
    <Text
      layout={{ position: 'absolute', top: 8, left: 8, paddingHorizontal: 8, paddingVertical: 5 }}
      style={{ background: '#14191d', cornerRadius: 4 }}
      color="#8ae5af"
      fontSize={13}
    >
      {(rate ?? '—') + ' rAF/s'}
    </Text>
  );
}
