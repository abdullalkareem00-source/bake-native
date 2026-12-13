// expect: global-document

export function App() @{
  const title = document.title;
  <p>{title}</p>
}
