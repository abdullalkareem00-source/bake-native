import { useState } from 'react';
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from '../components/ui/context-menu';

export function ContextMenuDemo() {
  const [bookmarks, setBookmarks] = useState(true);
  const [person, setPerson] = useState('pedro');
  const [action, setAction] = useState('');
  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger className="flex h-36 w-full max-w-xs items-center justify-center rounded-md border bg-muted/40 text-sm">
          Long-press or right-click here
        </ContextMenuTrigger>
        <ContextMenuContent className="w-52">
          <ContextMenuItem inset onSelect={() => setAction('Back')}>
            Back<ContextMenuShortcut>⌘[</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem inset disabled>
            Forward<ContextMenuShortcut>⌘]</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem inset onSelect={() => setAction('Reload')}>
            Reload<ContextMenuShortcut>⌘R</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuCheckboxItem checked={bookmarks} onCheckedChange={setBookmarks}>
            Show Bookmarks
          </ContextMenuCheckboxItem>
          <ContextMenuSeparator />
          <ContextMenuRadioGroup value={person} onValueChange={setPerson}>
            <ContextMenuLabel inset>People</ContextMenuLabel>
            <ContextMenuRadioItem value="pedro">Pedro Duarte</ContextMenuRadioItem>
            <ContextMenuRadioItem value="colm">Colm Tuite</ContextMenuRadioItem>
          </ContextMenuRadioGroup>
        </ContextMenuContent>
      </ContextMenu>
      {action && <p role="status">Last: {action}</p>}
    </>
  );
}
