'use client';
import type { ReactNode } from 'react';
import { RootProvider } from 'fumadocs-ui/provider/waku';
import { FumadocsPrefetchLink } from '@/components/prefetch-link';

export function Provider({ children }: { children: ReactNode }) {
  return <RootProvider components={{ Link: FumadocsPrefetchLink }}>{children}</RootProvider>;
}
