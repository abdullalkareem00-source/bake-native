// expect: view-gauge
// target: ios
// An app's own native view (native/views/Gauge.view.json) that the app implements on Android
// only (package.json "bakenative".views.Gauge): the iOS build fails with view-gauge. The view-<name>
// rule for every view, now that each target implements the first-party Video.
// native/views/generated: `bake native view gen native/views/Gauge.view.json` (the files this
// build reads).
import { Gauge } from '../native/views/generated/Gauge.tsrx';

export function App() @{
  <Gauge value={3} style={{ width: '100px', height: '20px' }} />
}
