// parity5: right-to-left layout and text. The whole screen is `dir="rtl"`: flex rows (row and
// row-reverse, wrap, space-between), grid columns and spans, start / end / center text,
// inline-logical margins, padding, borders and insets, `:dir()`, an ltr island, mixed bidi
// paragraphs (Hebrew with Latin, numbers, an inline-block and a bold run), Arabic joining and a
// scroll container that overflows on the left (it starts at its right end).
// Built only into the app-rtl variant (tests/e2e/parity5/variants.ts), which shows it first.
// Hebrew and Arabic letters come from the parity RTL faces (fonts/build_rtl.py), everything
// else from Bake Parity Sans (the face list and the root's gap are in the variant's global CSS:
// a component's scoped <style> does not reach its own root element).

export function Rtl() @{
  <main class="demo rtl-demo" dir="rtl">
    <h2 class="demo-title">פריסה מימין לשמאל</h2>
    <div class="rtl-row">
      <span class="chip">אחד</span>
      <span class="chip wide">שניים</span>
      <span class="chip">3</span>
    </div>
    <div class="rtl-row reverse">
      <span class="chip">אחד</span>
      <span class="chip wide">שניים</span>
      <span class="chip">3</span>
    </div>
    <div class="rtl-row between">
      <span class="chip">start</span>
      <span class="chip">end</span>
    </div>
    <div class="rtl-grid">
      <div class="cell">1</div>
      <div class="cell">2</div>
      <div class="cell">3</div>
      <div class="cell span">4 + 5</div>
      <div class="cell">6</div>
    </div>
    <p class="para">שלום עולם, זוהי פסקה ארוכה שנשברת על פני כמה שורות בתוך כרטיס צר.</p>
    <p class="para end">טקסט מיושר לסוף</p>
    <p class="para center">טקסט ממורכז</p>
    <div class="logical">
      <span class="badge">חדש</span>
      <p class="para">שוליים ומרווח לוגיים</p>
    </div>
    <div class="dirs">
      <span class="dir-chip">ימין</span>
      <span class="dir-chip" dir="ltr">left</span>
    </div>
    <div class="island" dir="ltr">
      <span class="chip">one</span>
      <span class="chip">two</span>
    </div>
    <p class="para mixed">גרסה <b>BakeNative 0.1</b> יצאה ב-2026 עם <span class="pill">RTL</span> ו-120 תיקונים.</p>
    <p class="para arabic">مرحبا بالعالم، هذه فقرة عربية قصيرة.</p>
    <div class="strip">
      <span class="tile">1</span>
      <span class="tile">2</span>
      <span class="tile">3</span>
      <span class="tile">4</span>
    </div>
    <style>
      .rtl-row { display: flex; gap: 8px; width: 300px; padding-inline-start: 12px; background-color: #f2f2f7; }
      .reverse { flex-direction: row-reverse; }
      .between { justify-content: space-between; }
      .chip { padding: 2px 8px; border-radius: 6px; background-color: #d1e3ff; font-size: 14px; line-height: 20px; }
      .wide { min-width: 70px; }
      .rtl-grid { display: grid; grid-template-columns: 60px 80px 1fr; gap: 6px; width: 280px; }
      .cell { background-color: #e5e5ea; font-size: 13px; line-height: 24px; padding-inline-start: 4px; }
      .span { grid-column: span 2; }
      .para { margin: 0; width: 240px; font-size: 16px; line-height: 22px; color: #1d1d1f; }
      .end { text-align: end; }
      .center { text-align: center; }
      .logical { position: relative; width: 260px; margin-inline-start: 20px; padding-inline: 16px 4px;
        border-inline-start: 4px solid #0a84ff; background-color: #f9f9fb; }
      .badge { position: absolute; top: 2px; inset-inline-end: 4px; padding: 0 6px; font-size: 11px; line-height: 16px;
        background-color: #ffd60a; }
      .dirs { display: flex; gap: 6px; }
      .dir-chip { padding: 0 6px; font-size: 13px; line-height: 20px; }
      .dir-chip:dir(rtl) { background-color: #ffcfcf; }
      .dir-chip:dir(ltr) { background-color: #cfeccf; }
      .island { display: flex; gap: 6px; width: 200px; background-color: #f2f2f7; }
      .mixed { width: 260px; }
      .pill { display: inline-block; padding: 0 5px; border: 1px solid #8a8a8e; border-radius: 6px; font-size: 12px; line-height: 16px; }
      .arabic { width: 200px; font-size: 18px; line-height: 28px; }
      .strip { display: flex; gap: 8px; width: 240px; overflow-x: auto; padding-inline: 6px; background-color: #f2f2f7; }
      .tile { flex: none; width: 90px; font-size: 14px; line-height: 40px; text-align: center; background-color: #d1e3ff; }
    </style>
  </main>
}
