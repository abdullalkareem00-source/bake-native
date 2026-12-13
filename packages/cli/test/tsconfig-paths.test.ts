import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'vitest';
import { stripJsonc, tsconfigPathsPlugin } from '../src/build.ts';

test('stripJsonc preserves /* and */ globs inside JSON string literals', () => {
  const input = `{
    // line comment
    "compilerOptions": {
      /* block comment */
      "paths": {
        "@/*": ["./src/*"], // inline comment
      },
    },
    "exclude": ["src/**/*.test.ts", "dist/**"],
  }`;
  const parsed = JSON.parse(stripJsonc(input));
  assert.deepEqual(parsed.compilerOptions.paths, { '@/*': ['./src/*'] });
  assert.deepEqual(parsed.exclude, ['src/**/*.test.ts', 'dist/**']);
});

test('tsconfigPathsPlugin resolves @/* aliases even when exclude contains /**/*.test.ts', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bake-tsconfig-paths-'));
  try {
    writeFileSync(
      join(dir, 'tsconfig.json'),
      JSON.stringify(
        {
          compilerOptions: {
            paths: { '@/*': ['./src/*'] },
          },
          exclude: ['src/**/*.test.ts'],
        },
        null,
        2,
      ),
    );
    const plugin = tsconfigPathsPlugin(dir);
    const seen: string[] = [];
    const ctx = {
      async resolve(candidate: string) {
        seen.push(candidate);
        return { id: candidate + '.ts' };
      },
    };
    const resolved = await plugin.resolveId.call(ctx, '@/lib/app-router', join(dir, 'src/main.tsx'), {});
    assert.ok(resolved);
    assert.equal(seen.length, 1);
    assert.ok(seen[0]!.endsWith('/src/lib/app-router'), `unexpected resolved target: ${seen[0]}`);
    assert.ok(!seen[0]!.includes('\\'), `expected forward slashes: ${seen[0]}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
