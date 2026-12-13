// expect: intl-unsupported
// target: ios

export function App() @{
  const one = new Intl.PluralRules('en').select(1);
  <p>{one}</p>
}
