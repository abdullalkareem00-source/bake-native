// Oracle tests (@tanstack/oracles): the same setup as vitest.config.ts, selecting only the
// oracle files. Run them through the gap check: `pnpm oracles` (see AGENTS.md, "Oracle tests").
import { defineConfig } from 'vitest/config';
import base from './vitest.config.ts';

export default defineConfig({
  ...base,
  test: { ...base.test, include: ['packages/**/*.oracle.test.ts', 'tools/**/*.oracle.test.ts', 'tests/**/*.oracle.test.ts'] },
});
