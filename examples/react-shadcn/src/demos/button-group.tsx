import { useState } from 'react';
import { ArchiveIcon, ArrowLeftIcon, ClockIcon } from 'lucide-react';
import { Button } from '../components/ui/button';
import { ButtonGroup } from '../components/ui/button-group';

export function ButtonGroupDemo() {
  const [folder, setFolder] = useState('Inbox');
  return (
    <div className="flex flex-col items-start gap-4">
      <ButtonGroup>
        <ButtonGroup>
          <Button variant="outline" size="icon" aria-label="Go Back" onClick={() => setFolder('Inbox')}>
            <ArrowLeftIcon />
          </Button>
        </ButtonGroup>
        <ButtonGroup>
          <Button variant="outline" onClick={() => setFolder('Archived')}>
            <ArchiveIcon />
            Archive
          </Button>
          <Button variant="outline" onClick={() => setFolder('Snoozed')}>
            <ClockIcon />
            Snooze
          </Button>
        </ButtonGroup>
      </ButtonGroup>
      <p role="status">{folder}</p>
    </div>
  );
}
