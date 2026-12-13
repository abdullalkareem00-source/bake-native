import { llms, loader } from 'fumadocs-core/source';
import {
  Blocks,
  BookOpen,
  Code2,
  Compass,
  Cpu,
  Layers,
  LayoutGrid,
  Package,
  Rocket,
  Route,
  Smartphone,
  Wrench,
} from 'lucide-react';
import { createElement, type ComponentType } from 'react';
import { FrameworkLogo } from '@/components/framework-logo';
import { docsRoute } from './shared';
import { defineDocs } from 'fumadocs-mdx/macro';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';

const sidebarIcons: Record<string, ComponentType> = {
  Blocks,
  BookOpen,
  Code2,
  Compass,
  Cpu,
  Layers,
  LayoutGrid,
  Package,
  Rocket,
  Route,
  Smartphone,
  Wrench,
};

const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    schema: pageSchema,
    postprocess: {
      includeProcessedMarkdown: true,
    },
  },
  meta: {
    schema: metaSchema,
  },
});

// See https://fumadocs.dev/docs/headless/source-api for more info
export const source = loader({
  baseUrl: docsRoute,
  source: docs.toFumadocsSource(),
  icon: (icon) => {
    if (icon === 'react' || icon === 'octane') {
      return createElement(FrameworkLogo, { framework: icon });
    }
    const Icon = icon ? sidebarIcons[icon] : undefined;
    return Icon ? createElement(Icon) : undefined;
  },
});

export const docsLlms = llms(source, {
  renderPage: async (page) => `# ${page.data.title} (${page.url})

${await page.data.getText('processed')}`,
  // link to the files under `/llms.mdx`
  renderUrl: (item) => (/^\/.*\.(md|txt)$/.test(item.url) ? `/llms.mdx${item.url}` : item.url),
});
