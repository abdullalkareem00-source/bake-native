import { useState } from 'react';
import { Checkbox } from '../components/ui/checkbox';
import { Label } from '../components/ui/label';

export function LabelDemo() {
  const [checked, setChecked] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Checkbox id="terms" checked={checked} onCheckedChange={(value) => setChecked(value === true)} />
        <Label htmlFor="terms" data-testid="terms-caption">
          Accept terms and conditions
        </Label>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {checked ? 'Terms accepted' : 'Terms not accepted'}
      </p>
    </div>
  );
}
