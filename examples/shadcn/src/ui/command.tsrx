// A command palette in the style of shadcn's Command (cmdk inside a Dialog). @octanejs/shadcn has
// no command family (cmdk measures and scrolls DOM nodes), so the list is app-owned: the screen
// passes the groups and the query, the palette filters by label and keywords, Arrow keys move the
// active option and Enter runs it (keydown from the focused field), a tap runs one. As cmdk: the
// field is a combobox whose aria-activedescendant is the active option of the listbox it controls
// (screen readers follow the active option while the focus stays in the field). Rendered inside
// <Dialog> (dialog.tsrx), which moves the focus to the field when it opens.
export function Command(props) @{
  const q = props.query.trim().toLowerCase();
  const groups = props.groups
    .map((g) => ({ ...g, items: g.items.filter((it) => !q || (it.label + ' ' + (it.keywords ?? '')).toLowerCase().includes(q)) }))
    .filter((g) => g.items.length > 0);
  const flat = groups.flatMap((g) => g.items);
  const active = Math.min(props.active, flat.length - 1);
  const activeId = flat[active]?.id;
  <div data-slot="command" class="flex w-full flex-col overflow-hidden rounded-xl bg-popover text-popover-foreground">
    <div data-slot="command-input-wrapper" class="flex h-11 items-center gap-2 border-b px-3">
      <svg class="size-4 shrink-0 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </svg>
      <input
        data-slot="command-input"
        role="combobox"
        aria-expanded="true"
        aria-controls="command-list"
        aria-activedescendant={activeId ? 'command-item-' + activeId : undefined}
        aria-label="Search commands"
        placeholder="Type a command or search…"
        value={props.query}
        class="h-10 w-full min-w-0 border-0 bg-transparent text-sm outline-none"
        onInput={(e) => props.onQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); props.onActiveChange(Math.min(active + 1, flat.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); props.onActiveChange(Math.max(active - 1, 0)); }
          if (e.key === 'Enter' && flat[active]) props.onRun(flat[active]);
        }}
      />
    </div>
    <div role="listbox" id="command-list" aria-label="Commands" data-slot="command-list" class="flex max-h-72 flex-col overflow-y-auto p-1">
      @if (flat.length === 0) {
        <div data-slot="command-empty" class="py-6 text-center text-sm text-muted-foreground">No results found.</div>
      }
      @for (const g of groups; key g.heading) {
        <CommandGroup group={g} activeId={activeId} onRun={props.onRun} />
      }
    </div>
  </div>
}


function CommandGroup(props) @{
  <div role="group" aria-label={props.group.heading} data-slot="command-group" class="flex flex-col">
    <div class="px-2 py-1.5 text-xs font-medium text-muted-foreground">{props.group.heading}</div>
    @for (const it of props.group.items; key it.id) {
      <div
        role="option"
        id={'command-item-' + it.id}
        aria-selected={it.id === props.activeId}
        data-slot="command-item"
        data-selected={it.id === props.activeId ? 'true' : 'false'}
        class="flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm select-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground"
        onClick={() => props.onRun(it)}
      >
        <span class="flex-1">{it.label}</span>
        <span data-slot="command-shortcut" class="text-xs tracking-widest text-muted-foreground">{it.shortcut ?? ''}</span>
      </div>
    }
  </div>
}
