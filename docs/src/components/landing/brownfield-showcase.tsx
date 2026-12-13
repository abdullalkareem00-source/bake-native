'use client';

import { useId, useState, type KeyboardEvent } from 'react';
import { usePackageManager } from './package-command';
import type { PackageManager } from '@/lib/package-manager';
import { FileCode2 } from 'lucide-react';

export interface BrownfieldSnippet {
  id: string;
  label: string;
  filename: string;
  html: string | Record<PackageManager, string>;
}

const TIPS = [0, 2, 3, 5] as const;
const SUBTOTAL = 24;

function usd(n: number): string {
  return `$${n.toFixed(2)}`;
}

// A host app screen with one embedded BakeNative card. Tapping a tip runs the same round trip as
// the UIKit snippet: the card calls setTip, and the native order summary below it updates.
function HostAppDemo() {
  const [tip, setTip] = useState<number>(3);
  const [calls, setCalls] = useState(0);
  const choose = (value: number) => {
    setTip(value);
    setCalls((n) => n + 1);
  };

  return (
    <div className="lp-bf-demo">
      <div className="lp-bf-device" role="group" aria-label="Existing app with an embedded BakeNative card">
        <div className="lp-bf-status" aria-hidden="true">
          <span>9:41</span>
          <span className="lp-bf-status-icons">
            <i />
            <i />
            <i />
          </span>
        </div>

        <div className="lp-bf-layer lp-bf-layer-native">
          <span className="lp-bf-layer-tag">UIKit</span>
          <div className="lp-bf-nav">
            <span className="lp-bf-nav-back">‹ Orders</span>
            <strong>Order #1042</strong>
            <span className="lp-bf-nav-spacer" />
          </div>
        </div>

        <div className="lp-bf-layer lp-bf-layer-bake">
          <span className="lp-bf-layer-tag">BakeNativeRootView · React</span>
          <div className="lp-bf-courier">
            <span className="lp-bf-avatar" aria-hidden="true">
              M
            </span>
            <div>
              <strong>Arriving in 12 min</strong>
              <span>Mina is on the way with your order</span>
            </div>
          </div>
          <ol className="lp-bf-steps" aria-label="Delivery progress">
            <li data-done="true">Picked up</li>
            <li data-done="true">On the way</li>
            <li>Delivered</li>
          </ol>
          <div className="lp-bf-tip">
            <span>Tip your courier</span>
            <div className="lp-bf-tip-chips" role="radiogroup" aria-label="Tip">
              {TIPS.map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={tip === value}
                  className="lp-bf-chip"
                  onClick={() => choose(value)}
                >
                  {value === 0 ? 'None' : `$${value}`}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lp-bf-layer lp-bf-layer-native">
          <span className="lp-bf-layer-tag">UIKit</span>
          <dl className="lp-bf-summary">
            <div>
              <dt>Subtotal</dt>
              <dd>{usd(SUBTOTAL)}</dd>
            </div>
            <div key={calls} className={calls > 0 ? 'lp-bf-flash' : undefined}>
              <dt>Tip</dt>
              <dd>{usd(tip)}</dd>
            </div>
            <div className="lp-bf-total">
              <dt>Total</dt>
              <dd>{usd(SUBTOTAL + tip)}</dd>
            </div>
          </dl>
        </div>

        <div className="lp-bf-tabbar" aria-hidden="true">
          <span>Home</span>
          <span data-active="true">Orders</span>
          <span>Account</span>
        </div>
      </div>

      <p className="lp-bf-bridge" aria-live="polite">
        <code>OrderScreen.setTip({tip})</code>
        <span aria-hidden="true">→</span>
        <code>applyTip()</code>
        <span aria-hidden="true">→</span>
        <span>native Tip row {usd(tip)}</span>
      </p>
      <p className="lp-bf-legend">
        <span>
          <span className="lp-bf-swatch lp-bf-swatch-native" /> Your app, unchanged
        </span>
        <span>
          <span className="lp-bf-swatch lp-bf-swatch-bake" /> Your BakeNative card
        </span>
      </p>
    </div>
  );
}

export function BrownfieldShowcase({ snippets }: { snippets: readonly BrownfieldSnippet[] }) {
  const id = useId();
  const manager = usePackageManager();
  const [active, setActive] = useState(0);
  const current = snippets[active] ?? snippets[0];

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case 'ArrowLeft':
        next = (index + snippets.length - 1) % snippets.length;
        break;
      case 'ArrowRight':
        next = (index + 1) % snippets.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = snippets.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setActive(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  }

  return (
    <div className="lp-bf-grid">
      <div className="lp-card lp-bf-schematic" aria-label="Brownfield host embedding">
        <HostAppDemo />

        <div className="lp-bf-bundle-row">
          <div className="lp-bf-bundle">
            <strong>SwiftPM</strong>
            <span>0 CocoaPods</span>
          </div>
          <div className="lp-bf-bundle">
            <strong>Isolated</strong>
            <span>1 runtime, N bundles</span>
          </div>
          <div className="lp-bf-bundle">
            <strong>Two-way JSI</strong>
            <span>Typed host modules</span>
          </div>
        </div>
      </div>

      <div className="lp-card lp-bf-code-panel">
        <div className="lp-demo-tabs" role="tablist" aria-label="Host targets">
          {snippets.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`${id}-tab-${index}`}
              aria-controls={`${id}-panel`}
              aria-selected={index === active}
              tabIndex={index === active ? 0 : -1}
              onClick={() => setActive(index)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {current ? (
          <figure
            className="lp-code lp-bf-figure"
            id={`${id}-panel`}
            role="tabpanel"
            aria-labelledby={`${id}-tab-${active}`}
          >
            <figcaption className="lp-code-head">
              <FileCode2 size={14} strokeWidth={1.75} aria-hidden="true" />
              {current.filename}
            </figcaption>
            <div
              className="lp-bf-code-scroll"
              dangerouslySetInnerHTML={{
                __html: typeof current.html === 'string' ? current.html : current.html[manager],
              }}
            />
          </figure>
        ) : null}
      </div>
    </div>
  );
}
