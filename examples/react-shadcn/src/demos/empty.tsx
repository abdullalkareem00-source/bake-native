import { useState } from 'react';
import { FolderCodeIcon } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../components/ui/empty';

export function EmptyDemo() {
  const [created, setCreated] = useState(false);
  if (created)
    return (
      <div className="flex flex-col items-center gap-4">
        <p role="status">My first project</p>
        <Button variant="outline" onClick={() => setCreated(false)}>
          Remove project
        </Button>
      </div>
    );
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FolderCodeIcon />
        </EmptyMedia>
        <EmptyTitle>No Projects Yet</EmptyTitle>
        <EmptyDescription>
          You haven't created any projects yet. Get started by creating your first project.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button onClick={() => setCreated(true)}>Create Project</Button>
      </EmptyContent>
    </Empty>
  );
}
