import { runVerify } from '../packages/cli/dist/internal.js';

runVerify().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
});
