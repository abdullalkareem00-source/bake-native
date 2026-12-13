// expect: visual-viewport-event
// visualViewport dispatches only resize and scroll.
import { useEffect } from 'octane';

export function App() @{
  useEffect(() => {
    const onClick = () => console.log('click');
    visualViewport.addEventListener('click', onClick);
    return () => visualViewport.removeEventListener('resize', onClick);
  }, []);
  <p>Viewport</p>
}
