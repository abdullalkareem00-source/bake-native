'use client';

import { MarkdownCopyButton, ViewOptionsPopover } from 'fumadocs-ui/layouts/docs/page';
import { frameworkUrl } from '@/lib/framework-markdown';
import { useFramework } from './framework-context';

export function FrameworkPageActions({
  markdownUrl,
  githubUrl,
  hasTabs,
}: {
  markdownUrl: string;
  githubUrl: string;
  hasTabs: boolean;
}) {
  const { framework } = useFramework();
  const url = hasTabs ? frameworkUrl(markdownUrl, framework) : markdownUrl;
  return (
    <div className="flex flex-row gap-2 items-center border-b pt-2 pb-6">
      <MarkdownCopyButton key={url} markdownUrl={url} />
      <ViewOptionsPopover markdownUrl={url} githubUrl={githubUrl} />
    </div>
  );
}
