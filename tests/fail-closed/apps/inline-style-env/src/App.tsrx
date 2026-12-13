// expect: css-env
// The on-screen keyboard is not an env() variable on native targets (yet).

export function App() @{
  <div style={{ paddingBottom: 'env(keyboard-inset-height, 0px)' }}>Composer</div>
}
