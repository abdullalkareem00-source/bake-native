import { useEffect, useState } from 'octane';
import { NativeModuleRegistry } from '@bake-native/octane';
import { RuntimeButton } from '../native/views/generated/RuntimeButton.tsrx';

export function App() @{
  const [label, setLabel] = useState('Before tap');
  const [module, setModule] = useState('Waiting for the host');
  const [event, setEvent] = useState('Waiting for a tap');

  useEffect(() => { NativeModuleRegistry.getEnforcing('RuntimeProbe').label().then(setModule); }, []);

  <main style={{ padding: '16px', fontFamily: 'system-ui' }}>
    <h1>{'AAR consumer'}</h1>
    <p>{module}</p>
    <RuntimeButton label={label} style={{ width: '240px', height: '56px' }} onButtonAction={({ label: pressed }) => {
      setEvent('Pressed ' + pressed);
      setLabel('After tap');
    }} />
    <p>{event}</p>
  </main>
}
