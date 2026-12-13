import { BadgeCheckIcon } from 'lucide-react';
import { Badge } from '../components/ui/badge';

export function BadgeDemo() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge>Badge</Badge>
      <Badge variant="secondary">Secondary</Badge>
      <Badge variant="destructive">Destructive</Badge>
      <Badge variant="outline">Outline</Badge>
      <Badge variant="secondary">
        <BadgeCheckIcon />
        Verified
      </Badge>
      <Badge className="rounded-full px-1 tabular-nums">8</Badge>
    </div>
  );
}
