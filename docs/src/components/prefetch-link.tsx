'use client';

import type { ComponentProps } from 'react';
import { Link as WakuLink, type LinkProps as WakuLinkProps } from 'waku/router/client';

const PREFETCH_ONCE = { mode: 'once' } as const;

function canPrefetchHref(href: string): boolean {
  return Boolean(href) && !href.startsWith('#') && !href.startsWith('/llms') && !href.endsWith('.md');
}

/**
 * Waku `<Link>` wrapper that prefetches static/RSC routes once they enter the
 * viewport (and on pointer enter as a fallback).
 */
export function Link({ to, unstable_prefetchOnView, unstable_prefetchOnEnter, ...props }: WakuLinkProps) {
  const shouldPrefetch = typeof to === 'string' && canPrefetchHref(to);
  return (
    <WakuLink
      to={to}
      unstable_prefetchOnView={unstable_prefetchOnView ?? (shouldPrefetch ? PREFETCH_ONCE : undefined)}
      unstable_prefetchOnEnter={unstable_prefetchOnEnter ?? (shouldPrefetch ? PREFETCH_ONCE : undefined)}
      {...props}
    />
  );
}

/**
 * Fumadocs `Framework['Link']` adapter enabling Waku viewport prefetch for all
 * docs navigation, sidebar, card, and MDX links.
 */
export function FumadocsPrefetchLink({
  href = '#',
  prefetch = true,
  children,
  ...props
}: ComponentProps<'a'> & { prefetch?: boolean }) {
  const shouldPrefetch = prefetch && canPrefetchHref(href);
  return (
    <WakuLink
      to={href as WakuLinkProps['to']}
      children={children}
      unstable_prefetchOnView={shouldPrefetch ? PREFETCH_ONCE : undefined}
      unstable_prefetchOnEnter={shouldPrefetch ? PREFETCH_ONCE : undefined}
      {...props}
    />
  );
}
