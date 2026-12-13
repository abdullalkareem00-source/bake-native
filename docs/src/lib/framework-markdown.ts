// Fumadocs keeps our custom MDX tags in processed Markdown. Select only the
// framework examples, leaving platform tabs, code fences and shared steps intact.
export const frameworks = ['react', 'octane'] as const;
export type Framework = (typeof frameworks)[number];

export function frameworkUrl(url: string, framework: Framework) {
  return url.replace(/\.md$/, '.' + framework + '.md');
}

export function frameworkMarkdown(markdown: string, framework: Framework) {
  const lines: string[] = [];
  let fence = '';
  let active: string | undefined;
  for (const line of markdown.split('\n')) {
    const token = line.trim();
    if (!fence) {
      if (/^<FrameworkTabs(?:\s[^>]*)?>$/.test(token) || token === '</FrameworkTabs>') continue;
      const tab = token.match(/^<FrameworkTab value="([^"]+)">$/);
      if (tab) {
        active = tab[1]!.toLowerCase();
        continue;
      }
      if (token === '</FrameworkTab>') {
        active = undefined;
        continue;
      }
      fence = token.match(/^(?:`{3,}|~{3,})/)?.[0] ?? '';
    } else if (token.startsWith(fence) && !token.slice(fence.length).replaceAll(fence[0]!, '')) {
      fence = '';
    }
    if (!active || active === framework) lines.push(line);
  }
  return lines.join('\n');
}
