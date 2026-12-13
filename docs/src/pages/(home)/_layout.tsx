import { PackageManagerProvider } from '@/components/landing/package-command';
import type { ReactNode } from 'react';
import { baseOptions } from '@/lib/layout.shared';
import { HomeLayout } from 'fumadocs-ui/layouts/home';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <HomeLayout {...baseOptions()}>
      <PackageManagerProvider>{children}</PackageManagerProvider>
    </HomeLayout>
  );
}
