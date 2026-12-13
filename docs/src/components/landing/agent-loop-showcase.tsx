'use client';

import { useId, useState, type KeyboardEvent } from 'react';
import { Check, CheckCircle2, Copy, FileCode2 } from 'lucide-react';
import { usePackageManager } from './package-command';
import { packageCommand } from '@/lib/package-manager';
import { landingBenchmarks } from '@/lib/landing-benchmarks';

const { totalViews, firstCommitMs, firstContentMs, hydratedMs } = landingBenchmarks.agentPerf;
const perfTimingLine =
  firstCommitMs != null
    ? `✓ firstCommitMs: ${firstCommitMs.toFixed(1)} ms · firstContentMs: ${firstContentMs.toFixed(1)} ms · hydrated: ${hydratedMs.toFixed(1)} ms`
    : `✓ firstContentMs: ${firstContentMs.toFixed(1)} ms · hydrated: ${hydratedMs.toFixed(1)} ms`;

const STEPS = [
  {
    id: 'check',
    title: 'Spec & contract checks',
    tag: 'bake check --json',
    summary: 'Verifies specs, @permission rules, target files, and CSS before bundling.',
    command: 'npx bake check --json',
    lines: [
      { kind: 'text', text: '{ "ok": true, "diagnostics": [],' },
      { kind: 'ok', text: '  "targets": { "web": { "ok": true, "checked": true },' },
      { kind: 'ok', text: '               "ios": { "ok": true, "checked": true },' },
      { kind: 'ok', text: '               "android": { "ok": true, "checked": true } } }' },
    ],
  },
  {
    id: 'build',
    title: 'Fail-closed JSON builds',
    tag: 'bake build --json',
    summary: 'Exact file, line, rule ID, and fix—never a silent device crash.',
    command: 'npx bake build --target web,ios,mac --json',
    lines: [
      {
        kind: 'err',
        text: '{ "ok": false, "targets": { "ios": { "ok": false, "diagnostics": ["src/Feed.tsx:12:18: error: the first render reads Date.now() (first-screen-read)."] } } }',
      },
      { kind: 'muted', text: '// Move Date.now() into useEffect for deterministic frame.baked, then rebuild:' },
      {
        kind: 'ok',
        text: '{ "ok": true, "diagnostics": [], "targets": { "web": { "ok": true }, "ios": { "ok": true }, "mac": { "ok": true } } }',
      },
    ],
  },
  {
    id: 'inspect',
    title: 'Drive, inspect & docs',
    tag: 'agent-device + bake inspect',
    summary: 'Tap real controls, inspect node & adoption telemetry, and read /llms.txt.',
    command: 'npx bake inspect node e4',
    lines: [
      { kind: 'text', text: '{ "ref": "e4", "role": "button", "name": "Add", "testId": "add-btn" }' },
      {
        kind: 'ok',
        text: `BakeNativeMetrics (onHydrated): bakedLoaded=true · viewsCreatedOnAdopt=0 · ${totalViews} views`,
      },
      { kind: 'ok', text: perfTimingLine },
      { kind: 'muted', text: 'Every doc page is served as Markdown at /llms.txt and /docs/<page>.md' },
    ],
  },
] as const;

export function AgentLoopShowcase() {
  const id = useId();
  const manager = usePackageManager();
  const prompt = [
    'Read https://bake-native.com/llms.txt. Check the configured targets, then run:',
    packageCommand('npx bake check --json', manager),
    packageCommand('npx bake build --json', manager),
  ].join('\n');
  const [active, setActive] = useState(0);
  const [copied, setCopied] = useState(false);
  const current = STEPS[active] ?? STEPS[0];

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case 'ArrowUp':
      case 'ArrowLeft':
        next = (index + STEPS.length - 1) % STEPS.length;
        break;
      case 'ArrowDown':
      case 'ArrowRight':
        next = (index + 1) % STEPS.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = STEPS.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setActive(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  }

  return (
    <div className="lp-agent-grid">
      <div className="lp-agent-steps" role="tablist" aria-label="Agent verification loop" aria-orientation="vertical">
        {STEPS.map((step, index) => (
          <button
            key={step.id}
            type="button"
            role="tab"
            id={`${id}-tab-${index}`}
            aria-controls={`${id}-panel`}
            aria-selected={index === active}
            tabIndex={index === active ? 0 : -1}
            className="lp-agent-step"
            onClick={() => setActive(index)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            <span className="lp-agent-tag">{step.tag}</span>
            <strong className="lp-agent-title">{step.title}</strong>
            <p className="lp-caption">{step.summary}</p>
          </button>
        ))}
      </div>

      <div
        id={`${id}-panel`}
        className="lp-card lp-agent-console"
        role="tabpanel"
        aria-labelledby={`${id}-tab-${active}`}
      >
        <div className="lp-code-head lp-code-head-between">
          <span className="inline-flex items-center gap-1.5">
            <FileCode2 size={14} strokeWidth={1.75} aria-hidden="true" />
            {current.tag}
          </span>
          <span className="inline-flex items-center gap-2">
            <button type="button" className="lp-agent-copy" onClick={copyPrompt}>
              {copied ? (
                <Check size={12} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Copy size={12} strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{copied ? 'Copied prompt' : 'Copy agent prompt'}</span>
            </button>
            <span className="lp-agent-live">
              <CheckCircle2 size={13} strokeWidth={2} aria-hidden="true" />
              exit 0
            </span>
          </span>
        </div>

        <div className="lp-agent-term">
          <div className="lp-agent-cmd">$ {packageCommand(current.command, manager)}</div>
          <div className="lp-agent-out">
            {current.lines.map((line) => (
              <div key={line.text} className="lp-agent-line" data-kind={line.kind}>
                {line.text}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
