import { Avatar, AvatarFallback } from '../components/ui/avatar';

export function AvatarDemo() {
  return (
    <div className="flex flex-row flex-wrap items-center gap-6">
      <Avatar>
        <AvatarFallback>CN</AvatarFallback>
      </Avatar>
      <Avatar className="rounded-lg">
        <AvatarFallback className="rounded-lg">ER</AvatarFallback>
      </Avatar>
      <div className="flex -space-x-2">
        <Avatar>
          <AvatarFallback>LR</AvatarFallback>
        </Avatar>
        <Avatar>
          <AvatarFallback>MK</AvatarFallback>
        </Avatar>
        <Avatar>
          <AvatarFallback>JS</AvatarFallback>
        </Avatar>
      </div>
    </div>
  );
}
