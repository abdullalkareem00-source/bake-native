'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';
import { packageCommand, packageManagerKey, packageManagers, type PackageManager } from '@/lib/package-manager';

const ManagerContext = createContext({
  manager: packageManagers[0] as PackageManager,
  select: (_value: string) => {},
});

export function PackageManagerProvider({ children }: { children: ReactNode }) {
  const [manager, setManager] = useState<PackageManager>(packageManagers[0]);

  useEffect(() => {
    const stored = sessionStorage.getItem(packageManagerKey) ?? localStorage.getItem(packageManagerKey);
    const choice = packageManagers.find((name) => name === stored);
    if (choice) setManager(choice);
  }, []);

  function select(value: string) {
    const choice = packageManagers.find((name) => name === value);
    if (!choice) return;
    setManager(choice);
    // Match Fumadocs CodeBlockTabs, including its session-first lookup.
    sessionStorage.setItem(packageManagerKey, choice);
    localStorage.setItem(packageManagerKey, choice);
  }

  return <ManagerContext.Provider value={{ manager, select }}>{children}</ManagerContext.Provider>;
}

export function usePackageManager() {
  return useContext(ManagerContext).manager;
}

export function PackageCommand({ command, className }: { command: string; className: string }) {
  const { manager, select } = useContext(ManagerContext);
  const text = packageCommand(command, manager);
  const [copied, setCopied] = useState<string>();

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(undefined), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <div className={className}>
      <select aria-label="Package manager" value={manager} onChange={(event) => select(event.target.value)}>
        {packageManagers.map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
      <button
        type="button"
        className="lp-command-copy"
        aria-label={`Copy command: ${text}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(text);
          } catch {
            setCopied(undefined);
          }
        }}
      >
        <code>{text}</code>
        <span className="lp-hb-copy-status" aria-live="polite">
          {copied === text ? (
            <>
              <Check size={12} /> Copied
            </>
          ) : (
            <>
              <Copy size={12} /> Copy
            </>
          )}
        </span>
      </button>
    </div>
  );
}
