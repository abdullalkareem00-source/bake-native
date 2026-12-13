import assert from 'node:assert/strict';
import { test } from 'vitest';
import { packageCommand, packageManagers } from '../docs/src/lib/package-manager.ts';

test('landing commands use the same local bake binary as the docs', () => {
  assert.deepEqual(
    packageManagers.map((pm) => packageCommand('npx bake add haptics', pm)),
    ['pnpm bake add haptics', 'npx bake add haptics', 'yarn bake add haptics', 'bunx bake add haptics'],
  );
});

test('multiline commands distinguish project scripts, external tools and package names', () => {
  const commands =
    'npm create bake-app my-app\ncd my-app\nnpm install\nnpm run ios\nnpx shadcn@latest add dialog\nnpx bake-tool';
  assert.equal(
    packageCommand(commands, 'yarn'),
    'yarn create bake-app my-app\ncd my-app\nyarn install\nyarn ios\nyarn dlx shadcn@latest add dialog\nyarn dlx bake-tool',
  );
  assert.equal(packageCommand('npm run ios\nnpm install -D vite', 'bun'), 'bun run ios\nbun add -D vite');
  assert.equal(packageCommand('npx bake add team/greeter@1.0.0', 'pnpm'), 'pnpm bake add team/greeter@1.0.0');
});
