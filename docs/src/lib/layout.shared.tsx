import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { appName, gitConfig } from './shared';

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: (
        <>
          {/* Logo assets from docs/logo (copied to public/). */}
          <img src="/bakenative-logo.svg" alt={appName} width={189} height={24} className="h-6 w-auto dark:hidden" />
          <img
            src="/bakenative-logo-dark.svg"
            alt={appName}
            width={189}
            height={24}
            className="hidden h-6 w-auto dark:block"
          />
        </>
      ),
    },
    links: [
      {
        text: 'Docs',
        url: '/docs',
        active: 'nested-url',
      },
      {
        text: 'Bake Inspector',
        url: '/playground',
        active: 'nested-url',
      },
    ],
    githubUrl: `https://github.com/${gitConfig.user}/${gitConfig.repo}`,
  };
}
