import { source } from '@/lib/source';
import { PageProps } from 'waku/router';
import { createRelativeLink } from 'fumadocs-ui/mdx';
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/docs/page';
import { unstable_notFound } from 'waku/router/server';
import { FrameworkPageActions } from '@/components/framework-page-actions';
import { getMDXComponents } from '@/components/mdx';
import { appName, contentDir, siteUrl, getPageImageUrl, gitConfig } from '@/lib/shared';

export default async function Page({ slugs }: PageProps<'/docs/[...slugs]'>) {
  const page = source.getPage(slugs);
  if (!page) unstable_notFound();

  const MDX = page.data.body;
  const markdownUrl = `/llms.mdx${page.url}.md`;
  return (
    <DocsPage
      toc={page.data.toc}
      full={page.data.full}
      tableOfContent={{ style: 'clerk' }}
      breadcrumb={{ enabled: true }}
    >
      <title>{`${page.data.title} | ${appName}`}</title>
      {page.data.description && <meta name="description" content={page.data.description} />}
      <link rel="canonical" href={siteUrl + page.url} />
      <meta property="og:url" content={siteUrl + page.url} />
      <meta property="og:title" content={page.data.title} />
      <meta property="og:image" content={siteUrl + getPageImageUrl(page).url} />
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription className="mb-0">{page.data.description}</DocsDescription>
      <FrameworkPageActions
        markdownUrl={markdownUrl}
        hasTabs={(await page.data.getText('processed')).includes('<FrameworkTabs')}
        githubUrl={`https://github.com/${gitConfig.user}/${gitConfig.repo}/blob/${gitConfig.branch}/${contentDir}/${encodeURI(page.path)}`}
      />
      <DocsBody>
        <MDX
          components={getMDXComponents({
            // this allows you to link to other pages with relative file paths
            a: createRelativeLink(source, page),
          })}
        />
      </DocsBody>
    </DocsPage>
  );
}

export async function getConfig() {
  const pages = source.generateParams().map((item) => (item.lang ? [item.lang, ...item.slug] : item.slug));

  return {
    render: 'static' as const,
    staticPaths: pages,
  } as const;
}
