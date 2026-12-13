import { useState } from 'react';
import { ArrowUpIcon, PlusIcon } from 'lucide-react';
import { Button } from '../components/ui/button';

export function ButtonDemo() {
  const [count, setCount] = useState(0);
  const press = () => setCount((n) => n + 1);
  return (
    <div className="flex flex-col items-start gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={press}>Default</Button>
        <Button onClick={press} variant="secondary">
          Secondary
        </Button>
        <Button onClick={press} variant="outline">
          Outline
        </Button>
        <Button onClick={press} variant="ghost">
          Ghost
        </Button>
        <Button onClick={press} variant="destructive">
          Destructive
        </Button>
        <Button onClick={press} variant="link">
          Link
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={press} size="sm">
          Small
        </Button>
        <Button onClick={press} size="lg">
          Large
        </Button>
        <Button onClick={press} variant="outline" size="icon" aria-label="Submit">
          <ArrowUpIcon />
        </Button>
        <Button onClick={press} variant="outline">
          <PlusIcon data-icon="inline-start" />
          New
        </Button>
        <Button disabled>Disabled</Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        Pressed {count} times
      </p>
    </div>
  );
}
