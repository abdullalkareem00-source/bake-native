import { frameworkMarkdown, frameworks } from '../docs/src/lib/framework-markdown.ts';

const install = /^\s*(?:(?:npm|pnpm|yarn|bun)\s+(?:install|i|add)\b|(?:npm|pnpm|yarn|bun)\s+link\b)/;
const local = /(?:^|[\s@"'])(?:(?:link|workspace|file|portal):|\.{1,2}[/\\])/;

export function installIssues(markdown: string) {
  const issues = new Set<string>();
  for (const framework of frameworks) {
    const selected = frameworkMarkdown(markdown, framework);
    for (const block of selected.matchAll(
      /^```(npm|sh|bash|shell|powershell|zsh|package-install)\b[^\n]*\n([\s\S]*?)^```/gm,
    )) {
      for (const line of block[2]!.replace(/\\\r?\n/g, ' ').split('\n')) {
        if (!install.test(line)) continue;
        if (local.test(line) || /^(?:npm|pnpm|yarn|bun)\s+link\b/.test(line.trim())) {
          issues.add('Use published package names in app installs. Local dependencies require a separate checkout.');
        }
        if (/@bake-native\//.test(line) && block[1] !== 'npm' && block[1] !== 'package-install') {
          issues.add('Use an npm fence for BakeNative packages so all package managers are available.');
        }
        for (const [, binding] of line.matchAll(/@bake-native\/(react|octane)-router\b/g)) {
          if (framework !== binding)
            issues.add('Only show the router for the selected framework inside FrameworkTabs.');
        }
      }
    }
  }
  return [...issues];
}
