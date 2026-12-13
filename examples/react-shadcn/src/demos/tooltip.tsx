import { useState } from 'react';
import { Button } from '../components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '../components/ui/tooltip';

export function TooltipDemo() {
  const [open, setOpen] = useState(false);
  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        <Button
          variant="outline"
          onPointerDown={(e) => {
            if (e.pointerType === 'touch') e.preventDefault();
          }}
          onClick={(e) => {
            e.preventDefault();
            setOpen(!open);
          }}
        >
          Hover or focus
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        <p>Add to library</p>
      </TooltipContent>
    </Tooltip>
  );
}
