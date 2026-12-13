'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { Framework } from '@/lib/framework-markdown';
export type { Framework } from '@/lib/framework-markdown';

const STORAGE_KEY = 'framework';

interface FrameworkContextValue {
  framework: Framework;
  setFramework: (next: Framework) => void;
}

const FrameworkContext = createContext<FrameworkContextValue>({
  framework: 'react',
  setFramework: () => {},
});

function readStoredFramework(): Framework | null {
  if (typeof window === 'undefined') return null;
  const raw = sessionStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(STORAGE_KEY);
  return raw === 'react' || raw === 'octane' ? raw : null;
}

export function FrameworkProvider({ children }: { children: ReactNode }) {
  const [framework, setFrameworkState] = useState<Framework>('react');

  useEffect(() => {
    const stored = readStoredFramework();
    if (stored) setFrameworkState(stored);
  }, []);

  const setFramework = useCallback((next: Framework) => {
    setFrameworkState(next);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(STORAGE_KEY, next);
      localStorage.setItem(STORAGE_KEY, next);
    }
  }, []);

  const value = useMemo(() => ({ framework, setFramework }), [framework, setFramework]);
  return <FrameworkContext.Provider value={value}>{children}</FrameworkContext.Provider>;
}

export function useFramework() {
  return useContext(FrameworkContext);
}
