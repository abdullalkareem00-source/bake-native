import { useState } from 'react';
import { useViewportHeight } from '../hooks/use-viewport-height';
import { Button } from '../components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';

export function DialogDemo() {
  const [name, setName] = useState('Pedro Duarte');
  const [draft, setDraft] = useState(name);
  const viewport = useViewportHeight();
  return (
    <div className="flex flex-col items-start gap-3">
      <Dialog
        onOpenChange={(open) => {
          if (open) setDraft(name);
        }}
      >
        <DialogTrigger asChild>
          <Button variant="outline">Edit profile</Button>
        </DialogTrigger>
        <DialogContent
          className="overflow-y-auto"
          style={viewport ? { top: viewport / 2, maxHeight: viewport - 16 } : undefined}
        >
          <DialogHeader>
            <DialogTitle>Edit profile</DialogTitle>
            <DialogDescription>Make changes to your profile here. Save when you're done.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <Label htmlFor="dialog-name">Name</Label>
            <Input id="dialog-name" value={draft} onChange={(e) => setDraft(e.target.value)} />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <DialogClose asChild>
              <Button onClick={() => setName(draft)}>Save changes</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <p role="status" className="text-sm text-muted-foreground">
        Name: {name}
      </p>
    </div>
  );
}
