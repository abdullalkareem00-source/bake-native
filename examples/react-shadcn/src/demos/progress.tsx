import { useState } from 'react';
import { Button } from '../components/ui/button';
import { Progress } from '../components/ui/progress';

export function ProgressDemo() {
  const [value, setValue] = useState(33);
  return (
    <div className="flex w-full max-w-sm flex-col gap-4">
      {/* shadcn's Progress keeps `value` for its Indicator and does not pass it to Radix's Root,
          so the demo states the value the progressbar announces. */}
      <Progress value={value} aria-valuenow={value} aria-label="Upload progress" />
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => setValue(Math.max(0, value - 11))}>
          −
        </Button>
        <Button variant="outline" size="sm" onClick={() => setValue(Math.min(100, value + 11))}>
          +
        </Button>
        <span role="status" className="text-sm text-muted-foreground">
          {value}%
        </span>
      </div>
    </div>
  );
}
