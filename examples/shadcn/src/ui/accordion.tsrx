import { useEffect, useLayoutEffect, useRef, useState } from 'octane';
import { cn } from '@octanejs/shadcn/cn';
import { presence } from './presence.ts';

const WEB = import.meta.env.BAKE_TARGET === 'web';

// @octanejs/shadcn Accordion (radix base, type="single" collapsible) on host elements: the screen
// owns the open item. The trigger is a <div role="button" tabindex="0" aria-expanded> (the Rust core
// does not draw element children, the chevron, of a <button>); the chevron turns with Tailwind's
// rotate-180 (the rotate property). The content opens and closes with shadcn's accordion-down /
// accordion-up height animation (`bake-accordion-*`, tailwind.css): its height goes from 0 to
// --radix-accordion-content-height, the content's measured height (onLayout on native,
// getBoundingClientRect on the web; Radix measures it the same way). A closing item stays mounted
// until accordion-up ends (presence.ts).
export function Accordion(props) @{
  <div data-slot="accordion" class={cn('flex w-full flex-col', props.class)}>
    {props.children}
  </div>
}

export function AccordionItem(props) @{
  const [mounted, setMounted] = useState(props.open);
  useEffect(() => {
    if (props.open) setMounted(true);
  }, [props.open]);
  const p = presence(props.open, mounted, setMounted, 'bake-accordion-up');
  const [height, setHeight] = useState(0);
  // Radix does not animate an item that is open when it mounts.
  const [mountedOpen, setMountedOpen] = useState(props.open);
  useEffect(() => {
    if (!props.open) setMountedOpen(false);
  }, [props.open]);
  const inner = useRef(null);
  // The web measures when the item opens or closes (a font that loaded since changes it).
  useLayoutEffect(() => {
    if (WEB && inner.current) setHeight(inner.current.getBoundingClientRect().height);
  }, [props.open]);
  <div data-slot="accordion-item" data-state={props.open ? 'open' : 'closed'} class={cn('border-b last:border-b-0', props.class)}>
    <div
      role="button"
      tabindex="0"
      aria-expanded={props.open}
      id={props.id + '-trigger'}
      data-slot="accordion-trigger"
      class="group/accordion-trigger relative flex flex-1 items-start justify-between gap-4 rounded-lg border border-transparent py-2.5 text-left text-sm font-medium transition-all outline-none hover:underline focus-visible:border-ring"
      onClick={props.onToggle}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') props.onToggle(); }}
    >
      <span>{props.title}</span>
      <svg
        data-slot="accordion-trigger-icon"
        class={cn('size-4 shrink-0 text-muted-foreground transition-transform', props.open ? 'rotate-180' : '')}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
    @if (p.present) {
      <div
        role="region"
        aria-labelledby={props.id + '-trigger'}
        data-slot="accordion-content"
        data-state={p.state}
        class={cn('overflow-hidden text-sm', p.state === 'closed' ? 'bake-accordion-up' : mountedOpen ? '' : 'bake-accordion-down')}
        style={{ '--radix-accordion-content-height': height + 'px' }}
        onAnimationEnd={p.onAnimationEnd}
      >
        <div
          class="pt-0 pb-2.5 text-muted-foreground"
          ref={inner}
          onLayout={WEB ? undefined : (e) => setHeight(e.height)}
        >
          {props.children}
        </div>
      </div>
    }
  </div>
}
