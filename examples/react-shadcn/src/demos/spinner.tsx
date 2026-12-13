import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Spinner } from '../components/ui/spinner';

export function SpinnerDemo() {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Spinner />
      <Button disabled size="sm">
        <Spinner data-icon="inline-start" />
        Loading...
      </Button>
      <Badge>
        <Spinner />
        Syncing
      </Badge>
    </div>
  );
}
