import { useState } from 'react';
import { BoldIcon, ItalicIcon } from 'lucide-react';
import { Toggle } from '../components/ui/toggle';

export function ToggleDemo() {
  const [bold, setBold] = useState(false);
  return (
    <div className="flex flex-col items-start gap-3">
      <div className="flex gap-2">
        <Toggle aria-label="Toggle bold" pressed={bold} onPressedChange={setBold}>
          <BoldIcon />
        </Toggle>
        <Toggle variant="outline" aria-label="Toggle italic">
          <ItalicIcon />
          Italic
        </Toggle>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        Bold {bold ? 'on' : 'off'}
      </p>
    </div>
  );
}
