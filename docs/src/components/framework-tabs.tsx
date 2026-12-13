'use client';

import type { ReactNode } from 'react';
import { Tabs } from 'fumadocs-ui/components/ui/tabs';
import { TabsContent, TabsList, TabsTrigger } from 'fumadocs-ui/components/tabs';
import { useFramework } from './framework-context';

export function FrameworkTabs({ children, label }: { children: ReactNode; label?: string }) {
  const { framework, setFramework } = useFramework();
  return (
    <Tabs
      className="my-4 flex flex-col overflow-hidden rounded-xl border bg-fd-secondary"
      value={framework}
      onValueChange={(next) => {
        if (next === 'react' || next === 'octane') setFramework(next);
      }}
    >
      <TabsList aria-label={label ?? 'Framework'}>
        {label && <span className="my-auto me-auto text-sm font-medium">{label}</span>}
        <TabsTrigger value="react">React</TabsTrigger>
        <TabsTrigger value="octane">Octane</TabsTrigger>
      </TabsList>
      {children}
    </Tabs>
  );
}

export function FrameworkTab({ value, children }: { value: 'React' | 'Octane'; children: ReactNode }) {
  return <TabsContent value={value.toLowerCase()}>{children}</TabsContent>;
}
