import { useState } from 'react';
import { useViewportHeight } from '../hooks/use-viewport-height';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '../components/ui/sheet';

const SIDES = ['top', 'right', 'bottom', 'left'] as const;

export function SheetDemo() {
  const viewport = useViewportHeight();
  const [username, setUsername] = useState('@peduarte');
  const [draft, setDraft] = useState(username);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {SIDES.map((side) => (
          <Sheet
            key={side}
            onOpenChange={(open) => {
              if (open) setDraft(username);
            }}
          >
            <SheetTrigger asChild>
              <Button variant="outline" className="capitalize">
                {side}
              </Button>
            </SheetTrigger>
            <SheetContent
              side={side}
              className="overflow-y-auto"
              style={
                viewport
                  ? {
                      maxHeight: viewport,
                      bottom: side === 'bottom' ? `calc(100% - ${viewport}px)` : undefined,
                    }
                  : undefined
              }
            >
              <SheetHeader>
                <SheetTitle>Edit profile</SheetTitle>
                <SheetDescription>Make changes to your profile here.</SheetDescription>
              </SheetHeader>
              <div className="grid gap-3 px-4">
                <Label htmlFor={`sheet-username-${side}`}>Username</Label>
                <Input id={`sheet-username-${side}`} value={draft} onChange={(e) => setDraft(e.target.value)} />
              </div>
              <SheetFooter>
                <SheetClose asChild>
                  <Button onClick={() => setUsername(draft)}>Save changes</Button>
                </SheetClose>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        ))}
      </div>
      <p role="status">Username: {username}</p>
    </>
  );
}
