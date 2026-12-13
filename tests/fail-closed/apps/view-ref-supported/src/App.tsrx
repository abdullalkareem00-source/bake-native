// expect: (none)
// A View's ref is its ViewRef: setTransform and setOpacity from a frame loop.
import { useEffect, useRef } from 'octane';
import { View, transform } from '@bake-native/octane';

export function App() @{
  const tile = useRef(null);
  useEffect(() => {
    let x = 0;
    let frame = requestAnimationFrame(function tick() {
      x = (x + 2) % 200;
      tile.current?.setTransform(transform().translate(x, 0));
      tile.current?.setOpacity(1 - x / 400);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  <View ref={tile} style={{ width: '40px', height: '40px', background: '#ef4444' }} />
}
