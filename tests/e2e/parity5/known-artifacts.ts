// Known artifacts of a parity5 device: differences that come from the device a cell ran on, not
// from BakeNative. They are not masked and the verdict does not change: a matching cell's report gets
// a note naming the artifact and the evidence, so the next reader does not chase it again.
// Add one only with evidence from a second device that draws the same build correctly.

export const KNOWN_ARTIFACTS = [
  {
    id: 'android-emulator-conic-seam',
    platform: 'android',
    device: 'emulator',
    variants: ['css-c1-paint', 'css-c1-paint-android'],
    node: 'div.p-tile.p-conic',
    what:
      "a dotted line of 0,255,255 (cyan) pixels along the conic-gradient's start angle, about 14 px per cell, " +
      'where the SweepGradient shader wraps from t = 1 to 0',
    evidence:
      "the Windows emulator's software GL (-gpu swiftshader_indirect); the same build on a phone (SM-A185N) " +
      "draws the seam in the gradient's colour, 0 cyan px in light and dark (2026-11-30)",
  },
];

/** The known artifacts a cell can show: its platform, whether it ran on an emulator, its variant. */
export function knownArtifacts({ platform, emulator, variant }) {
  return KNOWN_ARTIFACTS.filter(
    (a) => a.platform === platform && (a.device !== 'emulator' || emulator) && a.variants.includes(variant),
  );
}

/** The report note for one artifact. */
export const artifactNote = (a) =>
  `known artifact ${a.id} (${a.node}): ${a.what}; ${a.evidence}. Not masked (parity5/known-artifacts.ts)`;
