import type { ApiContext } from 'waku/router';
import { docsLlms, source } from '@/lib/source';
import { frameworkMarkdown, frameworks, frameworkUrl } from '@/lib/framework-markdown';

export async function GET(_: Request, { params }: ApiContext<'/llms.mdx/[...path]'>) {
  const url = `/${params.path.join('/')}`;
  const framework = frameworks.find(name => url.endsWith('.' + name + '.md'));
  const canonical = framework ? url.slice(0, -framework.length - 4) + '.md' : url;
  const result = await docsLlms.serve(canonical);
  if (!result) return new Response(null, { status: 404 });
  if (!framework) return result;
  return new Response(frameworkMarkdown(await result.text(), framework), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
}

export async function getConfig() {
  const staticPaths: string[][] = [];
  for (const file of await docsLlms.files()) {
    // `/llms.txt` and `/llms-full.txt` have their own routes
    if (!/^\/llms(-full)?\.txt$/.test(file)) staticPaths.push(decodeURI(file).slice(1).split('/'));
  }
  for (const page of source.getPages()) {
    if (!(await page.data.getText('processed')).includes('<FrameworkTabs')) continue;
    for (const framework of frameworks) {
      staticPaths.push(frameworkUrl(page.url + '.md', framework).slice(1).split('/'));
    }
  }
  return { render: 'static' as const, staticPaths } as const;
}
