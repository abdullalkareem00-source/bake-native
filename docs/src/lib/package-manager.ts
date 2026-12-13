export const packageManagers = ['pnpm', 'npm', 'yarn', 'bun'] as const;
export type PackageManager = (typeof packageManagers)[number];
export const packageManagerKey = 'package-manager';

// Keep MDX commands in npm syntax. The landing page uses the same transformation
// for its copy buttons and server-highlighted terminal examples.
export function packageCommand(command: string, manager: PackageManager): string {
  if (manager === 'npm') return command;
  const runner = manager === 'bun' ? 'bunx' : manager;
  return command
    .split('\n')
    .map((line) =>
      line
        .replace(/^npx bake(?=\s|$)/, `${runner} bake`)
        .replace(/^npx /, manager === 'bun' ? 'bunx ' : `${manager} dlx `)
        .replace(/^npm create /, `${manager} create `)
        .replace(/^npm install -g /, manager === 'yarn' ? 'yarn global add ' : `${manager} add -g `)
        .replace(/^npm install (?=\S)/, `${manager} add `)
        .replace(/^npm install$/, `${manager} install`)
        .replace(/^npm run /, manager === 'bun' ? 'bun run ' : `${manager} `),
    )
    .join('\n');
}
