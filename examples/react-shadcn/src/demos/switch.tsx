import { useState } from 'react';
import { Label } from '../components/ui/label';
import { Switch } from '../components/ui/switch';

// Each switch is inside its <Label> (a press on the label switches it, on every target).
export function SwitchDemo() {
  const [airplane, setAirplane] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <Label>
        <Switch checked={airplane} onCheckedChange={setAirplane} />
        Airplane Mode
      </Label>
      <Label>
        <Switch size="sm" defaultChecked />
        Small
      </Label>
      <p role="status" className="text-sm text-muted-foreground">
        Airplane mode {airplane ? 'on' : 'off'}
      </p>
    </div>
  );
}
