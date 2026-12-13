import { useState } from 'react';
import { Checkbox } from '../components/ui/checkbox';
import { Label } from '../components/ui/label';

export function CheckboxDemo() {
  const [terms, setTerms] = useState(false);
  return (
    <div className="flex flex-col gap-6">
      <Label className="gap-3">
        <Checkbox checked={terms} onCheckedChange={(v) => setTerms(v === true)} />
        <span data-testid="terms-caption">Accept terms and conditions</span>
      </Label>
      <Label className="items-start gap-3">
        <Checkbox defaultChecked />
        <div className="grid gap-2">
          <span>Enable notifications</span>
          <span className="text-sm font-normal text-muted-foreground">
            You can enable or disable notifications at any time.
          </span>
        </div>
      </Label>
      <Label className="gap-3">
        <Checkbox disabled />
        Disabled
      </Label>
      <p role="status" className="text-sm text-muted-foreground">
        {terms ? 'Terms accepted' : 'Terms not accepted'}
      </p>
    </div>
  );
}
