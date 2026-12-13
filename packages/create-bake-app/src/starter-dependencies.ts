import { execSync } from 'node:child_process';
import { join } from 'node:path';
import type { BakeRenderer, BakeTemplate } from './templates.ts';

type IndependentPackage = 'screens' | 'react-router' | 'octane-router';

// Keep createApp synchronous. Only fixed package names reach the shell.
function publishedVersion(name: IndependentPackage) {
  const spec = `@bake-native/${name}@latest`;
  const version = execSync(`npm view ${spec} version --prefer-online --fetch-retries=1`, {
    encoding: 'utf8',
    timeout: 30000,
  }).trim();
  if (!/^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(version)) {
    throw new Error(`Cannot resolve ${spec} to an exact version: ${version}`);
  }
  return version;
}

export function starterDependencies(
  renderer: BakeRenderer,
  template: BakeTemplate,
  mobile: boolean,
  checkout: string | undefined,
  resolveVersion = publishedVersion,
) {
  const dependencies: Record<string, string> = {};
  function add(name: IndependentPackage) {
    dependencies[`@bake-native/${name}`] = checkout
      ? `link:${join(checkout, 'packages', name).replaceAll('\\', '/')}`
      : resolveVersion(name);
  }
  // Both router bindings require screens as a peer, including on web.
  if (mobile || template === 'router') add('screens');
  if (template === 'router') add(`${renderer}-router`);
  return dependencies;
}
