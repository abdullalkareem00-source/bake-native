// expect: global-EventSource global-FormData

export function App() @{
  const open = () => new EventSource('https://example.com/live');
  const form = () => new FormData();
  <button onClick={() => { open(); form(); }}>Live</button>
}
