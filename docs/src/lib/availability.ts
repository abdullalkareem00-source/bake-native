import { readFileSync } from 'node:fs';
import { platformDocs } from './platform-docs.ts';
import core from '../../../packages/core/package.json' with { type: 'json' };
import react from '../../../packages/react/package.json' with { type: 'json' };
import octane from '../../../packages/octane/package.json' with { type: 'json' };
import reactRouter from '../../../packages/react-router/package.json' with { type: 'json' };
import octaneRouter from '../../../packages/octane-router/package.json' with { type: 'json' };
import cli from '../../../packages/cli/package.json' with { type: 'json' };
import index from '../../../registry/r/index.json' with { type: 'json' };

const platforms: Record<string, string> = {
  ios: 'iOS',
  android: 'Android',
  mac: 'macOS',
  windows: 'Windows',
  web: 'Web',
};

function versions(label: string, first: string, second: string) {
  return first === second ? label + ' ' + first : 'React ' + label + ' ' + first + ' · Octane ' + label + ' ' + second;
}

const scopes: Record<string, string> = {
  core: 'Core ' + core.version,
  renderer: versions('Renderers', react.version, octane.version),
  router: versions('Routers', reactRouter.version, octaneRouter.version),
  cli: 'Bake CLI ' + cli.version,
};

type Release = { module: string; platforms: string[]; bake: string };
const modules: Record<string, { latest: string; versions: Record<string, Release> }> = index.modules;

const restrictions = platformDocs(
  readFileSync(new URL('../../../registry/availability.d.ts', import.meta.url), 'utf8'),
);
for (const [id, entry] of restrictions) {
  const mod = modules[id];
  const release = mod?.versions[mod.latest];
  if (release?.module !== entry.name) throw new Error('Unknown module in availability.d.ts: ' + id);
  for (const target of entry.limits.keys()) {
    if (!release.platforms.includes(target)) throw new Error('Unknown platform for ' + id + ': ' + target);
  }
}

export type Availability = { scope?: string; module?: string; targets?: string };

export function availability({ scope, module: name, targets }: Availability) {
  if (!!scope === !!name) throw new Error('Availability needs one scope or module');
  let allowed = Object.keys(platforms);
  let version: string;
  const limits = name ? restrictions.get(name)?.limits : undefined;
  if (name) {
    if (targets !== undefined) throw new Error('Define module availability in the registry');
    if (!Object.hasOwn(modules, name)) throw new Error('Unknown module ' + name);
    const { latest, versions } = modules[name]!;
    const release = versions[latest]!;
    allowed = release.platforms.filter((id) => limits?.get(id) !== 'unavailable');
    version = name + ' ' + latest + ' · Bake ' + release.bake.replace(/^>=/, '≥');
  } else {
    if (!scope || !Object.hasOwn(scopes, scope)) throw new Error('Unknown scope ' + scope);
    version = scopes[scope]!;
  }
  const selected = targets === undefined ? allowed : targets.trim().split(/\s+/);
  for (const id of selected) {
    if (!Object.hasOwn(platforms, id) || !allowed.includes(id)) {
      throw new Error('Invalid target ' + id + ' for ' + (name ?? scope));
    }
  }
  const labels = Object.keys(platforms)
    .filter((id) => selected.includes(id))
    .map((id) => {
      const detail = limits?.get(id);
      if (!detail) return platforms[id]!;
      return platforms[id] + (/^\d/.test(detail) ? ' ' + detail : ' (' + detail + ')');
    });
  if (!labels.length) throw new Error('Missing platform support for ' + name);
  return { version, platforms: labels };
}
