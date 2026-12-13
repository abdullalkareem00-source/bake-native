import { useState } from 'react';
import { Label } from '../components/ui/label';
import { RadioGroup, RadioGroupItem } from '../components/ui/radio-group';

// Each radio is inside its <Label> (a press on the label picks it, on every target).
export function RadioGroupDemo() {
  const [value, setValue] = useState('comfortable');
  return (
    <div className="flex flex-col gap-4">
      <RadioGroup value={value} onValueChange={setValue}>
        {['default', 'comfortable', 'compact'].map((v) => (
          <Label key={v} className="gap-3 capitalize">
            <RadioGroupItem value={v} />
            {v}
          </Label>
        ))}
      </RadioGroup>
      <p role="status" className="text-sm text-muted-foreground">
        Density: {value}
      </p>
    </div>
  );
}
