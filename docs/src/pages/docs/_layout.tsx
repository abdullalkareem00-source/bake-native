import type { ReactNode } from 'react';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { FrameworkProvider } from '@/components/framework-context';
import { FrameworkPicker } from '@/components/framework-picker';
import { source } from '@/lib/source';
import { baseOptions } from '@/lib/layout.shared';

export default function Layout({ children }: { children: ReactNode }) {
  const tree = source.getPageTree();
  return (
    <FrameworkProvider>
      <DocsLayout {...baseOptions()} tree={tree} sidebar={{ banner: <FrameworkPicker /> }}>
        {children}
      </DocsLayout>
    </FrameworkProvider>
  );
}
