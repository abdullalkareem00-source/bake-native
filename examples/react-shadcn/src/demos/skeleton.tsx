import { Skeleton } from '../components/ui/skeleton';

export function SkeletonDemo() {
  return (
    <div role="img" aria-label="Loading profile" data-testid="profile-skeleton" className="flex items-center gap-4">
      <Skeleton className="size-12 rounded-full" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-[200px]" />
        <Skeleton className="h-4 w-[150px]" />
      </div>
    </div>
  );
}
