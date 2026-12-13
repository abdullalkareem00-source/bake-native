import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: { compiler: 'compiler/compiler.ts' },
  platform: 'node',
  format: 'esm',
  fixedExtension: false,
  target: 'node22',
  dts: false,
});
