'use client';

import { useId, useState, type KeyboardEvent } from 'react';
import { PackageCommand } from './package-command';
import { FrameworkLogo } from '@/components/framework-logo';

const TABS = [
  { id: 'react', label: 'React', framework: 'react', file: 'OrderBar.tsx' },
  { id: 'octane', label: 'Octane', framework: 'octane', file: 'OrderBar.tsrx' },
] as const;

export function CounterDemos({ code }: { code: readonly [string, string] }) {
  const id = useId();
  const [active, setActive] = useState(0);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowRight':
        next = (index + 1) % TABS.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = TABS.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setActive(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  }

  const selected = TABS[active] ?? TABS[0];

  return (
    <div className="lp-card lp-hb">
      <div className="lp-hb-head">
        <span className="lp-hb-file">
          <FrameworkLogo framework={selected.framework} />
          <span>{selected.file}</span>
        </span>
        <div className="lp-hb-tabs" role="tablist" aria-label="Framework syntax">
          {TABS.map(({ id: tabId, label }, index) => (
            <button
              key={tabId}
              type="button"
              role="tab"
              id={`${id}-tab-${index}`}
              aria-controls={`${id}-panel`}
              aria-selected={index === active}
              tabIndex={index === active ? 0 : -1}
              onClick={() => setActive(index)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${active}`} className="lp-hb-panel">
        <div className="lp-hb-code-stack">
          {code.map((html, index) => (
            <div
              key={TABS[index]?.id ?? index}
              className="lp-hb-code-layer"
              data-active={index === active}
              aria-hidden={index !== active}
              dangerouslySetInnerHTML={{ __html: html }}
            />
          ))}
        </div>

        <PackageCommand command="npm create bake-app my-app" className="lp-hb-foot" />
      </div>
    </div>
  );
}
