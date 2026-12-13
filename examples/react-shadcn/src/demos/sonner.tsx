import { toast } from 'sonner';
import { Button } from '../components/ui/button';

export function SonnerDemo() {
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        onClick={() => toast('Event has been created', { description: 'Sunday, December 03, 2023 at 9:00 AM' })}
      >
        Show Toast
      </Button>
      <Button
        variant="outline"
        onClick={() =>
          toast.success('Profile saved', { duration: Infinity, action: { label: 'Dismiss', onClick: () => {} } })
        }
      >
        Success
      </Button>
      <Button variant="outline" onClick={() => toast.error('Something went wrong')}>
        Error
      </Button>
    </div>
  );
}
