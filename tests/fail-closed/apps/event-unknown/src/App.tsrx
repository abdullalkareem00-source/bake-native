// expect: event-unknown

export function App() @{
  <div onFrobnicate={() => {}}>?</div>
}
