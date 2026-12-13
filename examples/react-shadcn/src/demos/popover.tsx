import { useState } from 'react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';

export function PopoverDemo() {
  const [open, setOpen] = useState(false);
  const [width, setWidth] = useState('100%');
  return (
    <div className="flex flex-col items-start gap-3">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline">Open popover</Button>
        </PopoverTrigger>
        <PopoverContent className="w-72" align="start">
          <div className="grid gap-4">
            <div className="grid gap-1.5">
              <h4 className="leading-none font-medium">Dimensions</h4>
              <p className="text-sm text-muted-foreground">Set the dimensions for the layer.</p>
            </div>
            <div className="grid grid-cols-3 items-center gap-4">
              <Label htmlFor="popover-width">Width</Label>
              <Input
                id="popover-width"
                value={width}
                onChange={(e) => setWidth(e.target.value)}
                className="col-span-2 h-8"
              />
            </div>
            <Button onClick={() => setOpen(false)}>Close popover</Button>
          </div>
        </PopoverContent>
      </Popover>
      <p role="status" className="text-sm text-muted-foreground">
        Width: {width}
      </p>
    </div>
  );
}
