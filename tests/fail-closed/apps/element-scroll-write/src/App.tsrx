// expect: element-scroll-write
// target: ios
import { useRef } from 'octane';

export function App() @{
  const box = useRef(null);
  const reset = () => {
    const el = box.current;
    if (!el) return;
    el.scrollTop = 0;
    el['scrollLeft'] += 1;
  };
  <div ref={box} onClick={reset}>Reset scroll</div>
}
