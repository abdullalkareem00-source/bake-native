// The module registry on a device (docs/design/native-module-specs.md): this bundle calls one app
// module unguarded, so manifest.json requires.nativeModules is ["Greeting"] and the generated
// registration (BakeNativeBundleModules.kt, bundle_modules.rs) has a required `greeting` parameter of
// root(...), typed by the spec (native/greeting/Greeting.native.ts). The example hosts open it with
// `--app tests/native-modules/registry`:
//   module passed    the boot check passes, the page shows the greeting from the host's screen
//   module left out  the open stops before JS (the boot check names Greeting)
// A 132 px header and twelve 48 px rows: a known page height for the fitsContent embed (708 px).
import { useState, useEffect } from 'octane';
import { NativeModuleRegistry } from '@bake-native/octane';

const ROWS = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, label: 'Row ' + (i + 1) }));

export function App() @{
  const [greeting, setGreeting] = useState('Waiting for native.Greeting');
  // Native calls go in an effect, never during render (the snapshot bake has no native modules).
  useEffect(() => {
    setGreeting(NativeModuleRegistry.getEnforcing('Greeting').hello('Ada'));
  }, []);

  <>
    <style>
      .greeting {
        height: 132px;
        box-sizing: border-box;
        padding: 16px;
        background: #1d4ed8;
        color: white;
        font-size: 22px;
      }
      .row {
        height: 48px;
        box-sizing: border-box;
        padding: 12px 16px;
        border-top: 1px solid #dddddd;
      }
    </style>
    <div>
      <div class="greeting" data-testid="greeting">{greeting as string}</div>
      @for (const r of ROWS; key r.id) {
        <div class="row">{r.label as string}</div>
      }
    </div>
  </>
}
