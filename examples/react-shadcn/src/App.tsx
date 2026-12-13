import { useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { Button } from './components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './components/ui/card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './components/ui/dialog';
import { Toaster } from './components/ui/sonner';
import { TooltipProvider } from './components/ui/tooltip';
import { COMPONENTS, Demo } from './gallery';
import './index.css';

// The first screen is the same on every run (no clock, no stored state): the settings card and
// the index of components. A component's page covers the index, which keeps its scroll position
// and is inert while the page is open.
export default function App() {
  const [weekly, setWeekly] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const entry = COMPONENTS.find((c) => c.id === open);
  return (
    <TooltipProvider>
      <main
        className="mx-auto max-w-xl space-y-5 px-6 py-12"
        inert={entry ? true : undefined}
        aria-hidden={entry ? true : undefined}
      >
        <h1 className="text-3xl font-semibold tracking-tight">shadcn/ui</h1>
        <Card>
          <CardHeader>
            <CardTitle>Notifications</CardTitle>
            <CardDescription>Choose which updates you receive.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-medium">Weekly summary</p>
              <span role="status" className="text-muted-foreground">
                {weekly ? 'Enabled' : 'Paused'}
              </span>
            </div>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline">Edit summary</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{weekly ? 'Pause weekly summary?' : 'Resume weekly summary?'}</DialogTitle>
                  <DialogDescription>Change when we send you an account summary.</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline">Cancel</Button>
                  </DialogClose>
                  <DialogClose asChild>
                    <Button onClick={() => setWeekly(!weekly)}>{weekly ? 'Pause summary' : 'Resume summary'}</Button>
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Components</CardTitle>
            <CardDescription>
              {COMPONENTS.length} components: the shadcn CLI's files, on app-owned stand-ins where a package does not
              build for native. Open one to try it.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col">
              {COMPONENTS.map((c) => (
                <li key={c.id} className="border-b last:border-b-0">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-3 py-3 text-left text-sm font-medium"
                    onClick={() => setOpen(c.id)}
                  >
                    {c.title}
                    <ChevronRightIcon className="size-4 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </main>
      {entry ? (
        <section aria-label={entry.title} className="fixed inset-0 z-40 overflow-y-auto bg-background">
          <div className="mx-auto flex max-w-xl flex-col gap-6 px-6 py-8">
            <Button
              variant="ghost"
              size="sm"
              className="self-start"
              aria-label="Back to components"
              onClick={() => setOpen(null)}
            >
              <ChevronLeftIcon />
              Components
            </Button>
            <div className="flex flex-col gap-1">
              <h2 className="text-2xl font-semibold tracking-tight">{entry.title}</h2>
              <p className="text-muted-foreground">{entry.description}</p>
            </div>
            <Demo id={entry.id} />
          </div>
        </section>
      ) : null}
      <Toaster />
    </TooltipProvider>
  );
}
