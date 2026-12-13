// parity5: a right-to-left document whose page is wider than the viewport. The variant's global
// CSS puts `direction: rtl` on html, so the root scroller's overflow is on the left and the page
// starts at its right end, as in Chromium (scrollX 0, negative toward the left): the row of tiles
// runs off the left edge, its first tile at the right. The text stays one line in the Hebrew
// face's own weight (no synthetic bold, no wrapped right-to-left line): the cell is about the
// scroll origin.
// Built only into the app-rtl-root variant (tests/e2e/parity5/variants.ts), which shows it first.

export function RtlRoot() @{
  <main class="demo rtl-root-demo">
    <h2 class="demo-title">שורה רחבה</h2>
    <div class="wide-row">
      <span class="tile">1</span>
      <span class="tile">2</span>
      <span class="tile">3</span>
      <span class="tile">4</span>
      <span class="tile">5</span>
      <span class="tile">6</span>
      <span class="tile">7</span>
      <span class="tile">8</span>
    </div>
    <p class="para">מתחיל בקצה הימני</p>
    <style>
      .wide-row { display: flex; gap: 8px; width: 1336px; padding-inline: 6px; background-color: #f2f2f7; }
      .tile { flex: none; width: 160px; font-size: 14px; line-height: 40px; text-align: center; background-color: #d1e3ff; }
      .demo-title { font-weight: 400; }
      .para { margin: 0; width: 240px; font-size: 16px; line-height: 22px; color: #1d1d1f; }
    </style>
  </main>
}
