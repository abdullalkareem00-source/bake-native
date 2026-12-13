// parity5: text ink measured against a reference rasterized by another OS.
//
// The Android cells compare with Chromium on the machine that runs the test (Windows: DirectWrite
// glyph masks, its gamma and contrast). Android's Skia rasterizes the same glyphs thinner: Chrome on
// an Android device measured 0.956 (light) and 0.905 (dark) of the desktop ink on the parity face
// (12-32 px, 400/700). A text node outside the ink band for that reason is still a failure; this
// module only names it, so the report keeps it apart from the differences the host must fix.
// With the reference rendered on the device itself (reference.ts `device`), nothing is named.

export const DESKTOP_VS_ANDROID = 'reference raster: desktop ClearType vs Android';

/** The text nodes whose only failure is the ink band (no move, no colour): `{ nodes, sels }`. */
export function inkOnly(report) {
  const nodes = report?.pixels?.hydrated?.text?.nodes ?? [];
  const hit = nodes.filter((n) => !n.ok && n.why?.length && n.why.every((w) => /^ink ×/.test(w)));
  return { nodes: hit.length, sels: hit.map((n) => n.sel) };
}

/**
 * Names the ink-only text failures of an Android cell judged against a desktop reference
 * (`report.classified[DESKTOP_VS_ANDROID]`); `onlyTextAndPixels` when the cell has no other failure
 * than text and pixels (structure equal), the cells this reference may fail on its own.
 */
export function classifyDesktopReference(report) {
  if (!report?.failures) return report;
  const ink = inkOnly(report);
  if (!ink.nodes) return report;
  const otherText = (report.pixels?.hydrated?.text?.nodes ?? []).filter((n) => !n.ok).length - ink.nodes;
  const others = report.failures.filter(
    (f) => !/^text \(/.test(f) && !/^pixels \((hydrated|snapshot frame)\)/.test(f) && !/^platform UI: matches/.test(f),
  );
  report.classified = {
    ...(report.classified ?? {}),
    [DESKTOP_VS_ANDROID]: {
      textNodes: ink.nodes,
      onlyTextAndPixels: otherText === 0 && others.length === 0 && !!report.structure?.ok,
    },
  };
  return report;
}
