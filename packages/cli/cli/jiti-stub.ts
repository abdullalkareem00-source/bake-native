// The bake bundle aliases `jiti` here: unconfig imports it for its own TS loader, which bake never
// uses (cli/config.ts gives every source its own parser, on Node's type stripping). Keeping jiti
// out keeps its 1.7 MB Babel build out of the CLI.
export function createJiti(): never {
  throw new Error('bake loads bake.config.ts with Node, not jiti');
}
