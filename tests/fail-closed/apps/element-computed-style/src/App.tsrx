// expect: element-computed-style
import { useRef } from 'octane';

export function App() @{
  const box = useRef(null);
  const read = () => console.log(getComputedStyle(box.current).color);
  <div ref={box} onClick={read}>{'Read the color'}</div>
}
