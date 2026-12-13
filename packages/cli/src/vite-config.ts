import type { InlineConfig, UserConfig } from 'vite';
import type { BuildTools } from './build-bundle.ts';

const managedBuildKeys = ['lib', 'outDir', 'write', 'watch', 'ssr', 'rollupOptions', 'rolldownOptions'] as const;
export type BakeViteOptions = Omit<UserConfig, 'root' | 'build'> & {
  build?: Omit<NonNullable<UserConfig['build']>, (typeof managedBuildKeys)[number]>;
};

/** Bake supplies the entry, output and HMR wiring for every target. */
export function validateViteConfig(value: unknown): string | undefined {
  if (value === undefined) return;
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return 'vite must be an object, for example vite: { plugins: [] }';
  const config = value as InlineConfig;
  if (config.plugins !== undefined && !Array.isArray(config.plugins)) return 'vite.plugins must be an array';
  for (const key of ['configFile', 'root'] as const) {
    if (key in config) return `Bake controls vite.${key}. Put Vite options directly in bake.config.ts.`;
  }
  if (config.build !== undefined) {
    if (!config.build || typeof config.build !== 'object' || Array.isArray(config.build))
      return 'vite.build must be an object';
    for (const key of managedBuildKeys) {
      if (key in config.build) return `Bake controls vite.build.${key} for web and native output.`;
    }
  }
}

/** Keep the Vite dependency lazy for commands that don't compile an app. */
export async function viteTools(
  options: UserConfig = {},
): Promise<Pick<BuildTools, 'build' | 'createServer' | 'parseAst'>> {
  const vite = await import('vite');
  function configure(base: InlineConfig): InlineConfig {
    const { plugins = [], ...user } = options;
    const merged = vite.mergeConfig(user, base);
    return { ...merged, configFile: false, plugins: [...(base.plugins ?? []), ...plugins] };
  }
  return {
    parseAst: vite.parseAst,
    build: (base = {}) => vite.build(configure(base)),
    createServer: (base = {}) => vite.createServer(configure(base)),
  };
}
