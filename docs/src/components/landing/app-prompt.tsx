'use client';

import { CalendarDays, Check, Copy, Dumbbell, Headphones, Pencil, ShoppingBag } from 'lucide-react';
import { useEffect, useState } from 'react';
import { appPrompt } from '@/lib/app-prompt';
import { usePackageManager } from './package-command';

const examples = [
  { icon: CalendarDays, name: 'a calendar app' },
  { icon: ShoppingBag, name: 'a shopping app' },
  { icon: Headphones, name: 'a music player' },
  { icon: Dumbbell, name: 'a fitness tracker' },
] as const;

export function AppPrompt() {
  const manager = usePackageManager();
  const [idea, setIdea] = useState('');
  const [editing, setEditing] = useState(false);
  const showExamples = !idea && !editing;
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle');
  const prompt = appPrompt(idea, manager);

  useEffect(() => {
    if (status !== 'copied') return;
    const timer = window.setTimeout(() => setStatus('idle'), 2200);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setStatus('copied');
    } catch {
      setStatus('manual');
    }
  }

  return (
    <form
      className="lp-prompt"
      onSubmit={(event) => {
        event.preventDefault();
        void copyPrompt();
      }}
    >
      <label className="lp-prompt-line">
        Build
        <span className="lp-idea">
          <input
            aria-label="Your app idea"
            aria-describedby="lp-idea-hint"
            placeholder={editing ? 'your own idea' : undefined}
            onFocus={() => setEditing(true)}
            onBlur={() => setEditing(false)}
            autoComplete="off"
            value={idea}
            onChange={(event) => {
              setIdea(event.target.value);
              setStatus('idle');
            }}
          />
          {showExamples && (
            <>
              <span className="lp-idea-examples" aria-hidden="true">
                {[...examples, examples[0]].map(({ icon: Icon, name }, index) => (
                  <span key={index}>
                    <Icon size={16} />
                    {name}
                  </span>
                ))}
              </span>
              <Pencil className="lp-idea-edit" size={12} aria-hidden="true" />
            </>
          )}
        </span>
        <span className="lp-prompt-brand">with BakeNative</span>
      </label>
      <span className="sr-only" id="lp-idea-hint">
        Leave blank to have your AI agent ask what you want to build.
      </span>
      <button
        type="submit"
        className="lp-btn lp-btn-secondary"
        aria-live="polite"
        aria-describedby={idea.trim() ? undefined : 'lp-idea-hint'}
      >
        {status === 'copied' ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        {status === 'copied' ? 'Copied' : 'Copy prompt'}
      </button>
      {status === 'manual' && (
        <label className="lp-prompt-manual">
          Clipboard unavailable. Select and copy this prompt.
          <textarea readOnly value={prompt} onFocus={(event) => event.target.select()} rows={5} />
        </label>
      )}
    </form>
  );
}
