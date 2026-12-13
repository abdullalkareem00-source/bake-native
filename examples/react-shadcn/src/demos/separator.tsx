import { Separator } from '../components/ui/separator';

export function SeparatorDemo() {
  return (
    <div>
      <div className="flex flex-col gap-1">
        <h4 className="text-sm leading-none font-medium">Radix Primitives</h4>
        <p className="text-sm text-muted-foreground">An open-source UI component library.</p>
      </div>
      <Separator className="my-4" data-testid="separator-horizontal" />
      <div className="flex h-5 items-center gap-4 text-sm">
        <div>Blog</div>
        <Separator orientation="vertical" data-testid="separator-vertical" />
        <div>Docs</div>
        <Separator orientation="vertical" data-testid="separator-vertical" />
        <div>Source</div>
      </div>
    </div>
  );
}
