import { useState } from 'react';
import { MinusIcon, PlusIcon } from 'lucide-react';
import { Button } from '../components/ui/button';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '../components/ui/drawer';

export function DrawerDemo() {
  const [goal, setGoal] = useState(350);
  const [saved, setSaved] = useState(goal);
  return (
    <>
      <Drawer
        onOpenChange={(open) => {
          if (open) setGoal(saved);
        }}
      >
        <DrawerTrigger asChild>
          <Button variant="outline">Open Drawer</Button>
        </DrawerTrigger>
        <DrawerContent>
          <div className="mx-auto w-full max-w-sm">
            <DrawerHeader>
              <DrawerTitle>Move Goal</DrawerTitle>
              <DrawerDescription>Set your daily activity goal.</DrawerDescription>
            </DrawerHeader>
            <div className="flex items-center justify-center gap-4 p-4">
              <Button
                variant="outline"
                size="icon"
                className="rounded-full"
                aria-label="Decrease"
                disabled={goal <= 200}
                onClick={() => setGoal(goal - 10)}
              >
                <MinusIcon />
              </Button>
              <div className="flex-1 text-center">
                <div className="text-7xl font-bold tracking-tighter">{goal}</div>
                <div className="text-[0.70rem] text-muted-foreground uppercase">Calories/day</div>
              </div>
              <Button
                variant="outline"
                size="icon"
                className="rounded-full"
                aria-label="Increase"
                disabled={goal >= 400}
                onClick={() => setGoal(goal + 10)}
              >
                <PlusIcon />
              </Button>
            </div>
            <DrawerFooter>
              <DrawerClose asChild>
                <Button onClick={() => setSaved(goal)}>Submit</Button>
              </DrawerClose>
              <DrawerClose asChild>
                <Button variant="outline">Cancel</Button>
              </DrawerClose>
            </DrawerFooter>
          </div>
        </DrawerContent>
      </Drawer>
      <p role="status">Daily goal: {saved}</p>
    </>
  );
}
