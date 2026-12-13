import { readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** A hot patch lives in a new round, but its host still loads images and fonts
 *  from the last full bundle at <out>/<round>/<platform>. A failed round can
 *  leave different platforms on different full bundles. */
export function pruneDevBuilds(currentRound: string, bundles: (string | undefined)[]) {
  const out = dirname(currentRound);
  const keep = new Set([currentRound]);
  for (const bundle of bundles) if (bundle) keep.add(dirname(bundle));
  for (const name of readdirSync(out)) {
    const round = join(out, name);
    if (!/^\d+$/.test(name) || keep.has(round)) continue;
    try {
      rmSync(round, { recursive: true, force: true });
    } catch {
      // A host can still hold a file open on Windows. Retry on the next round.
    }
  }
}
