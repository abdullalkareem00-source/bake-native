// parity5 (css-c1-paint): the paint side of CSS c1, one effect per tile so the per-node
// pixel attribution reads per effect. Outer / multiple / inset box shadows (blur sigma = blur / 2,
// spread, radius), outlines (solid / dashed / dotted, offsets, rounded), text shadows,
// radial and conic gradients, the first filter set (blur, brightness, contrast, grayscale,
// opacity, saturate, drop-shadow), a shadow on an `overflow: hidden` box (the children clip, the
// shadow does not), effects under group opacity, `background-clip: padding-box` on an inline span
// and on a box with unequal adjacent borders (each axis of the inner corner shrinks by its own
// border), and a visually hidden (`sr-only`) label whose own overflow clips its text. (A transformed tile is left out: parity5 compares
// Chrome's transformed getBoundingClientRect with the native layout frame.) Built only into the
// css-c1-paint variant (tests/e2e/parity5/variants.ts), which shows it first.

export function CssC1Paint() @{
  <main class="demo p-demo">
    <h2 class="demo-title">CSS c1 paint</h2>
    <div class="p-grid">
      <div class="p-tile p-shadow" data-testid="shadow"></div>
      <div class="p-tile p-shadow-multi" data-testid="shadow-multi"></div>
      <div class="p-tile p-inset" data-testid="shadow-inset"></div>
      <div class="p-tile p-outline-solid" data-testid="outline-solid"></div>
      <div class="p-tile p-outline-dashed" data-testid="outline-dashed"></div>
      <div class="p-tile p-outline-dotted" data-testid="outline-dotted"></div>
      <div class="p-tile p-outline-round" data-testid="outline-round"></div>
      <div class="p-tile p-text" data-testid="text-shadow">Shade</div>
      <div class="p-tile p-radial" data-testid="radial"></div>
      <div class="p-tile p-radial-ellipse" data-testid="radial-ellipse"></div>
      <div class="p-tile p-conic" data-testid="conic"></div>
      <div class="p-tile p-blur" data-testid="filter-blur"><div class="p-dot"></div></div>
      <div class="p-tile p-fill p-bright" data-testid="filter-brightness"></div>
      <div class="p-tile p-fill p-contrast" data-testid="filter-contrast"></div>
      <div class="p-tile p-fill p-gray" data-testid="filter-grayscale"></div>
      <div class="p-tile p-fill p-opacity" data-testid="filter-opacity"></div>
      <div class="p-tile p-fill p-saturate" data-testid="filter-saturate"></div>
      <div class="p-tile p-drop" data-testid="filter-drop-shadow"><div class="p-dot"></div></div>
      <div class="p-tile p-clip" data-testid="shadow-clip"><div class="p-big"></div></div>
      <div class="p-tile p-moved" data-testid="shadow-transform"></div>
      <div class="p-tile p-plain" data-testid="bgclip-inline"><span class="p-bgclip-span">x</span></div>
      <div class="p-tile p-bgclip-unequal" data-testid="bgclip-unequal"></div>
      <div class="p-tile p-plain p-sr" data-testid="sr-only"><span class="p-sr-label">Hidden label</span></div>
    </div>
    <style>
      .p-demo { gap: 10px; }
      .p-grid { display: flex; flex-wrap: wrap; gap: 26px; padding: 14px; width: 340px; }
      .p-tile { width: 80px; height: 50px; background-color: #e0e7ff; }
      .p-shadow { box-shadow: 4px 6px 12px 2px rgba(0, 0, 0, 0.35); }
      .p-shadow-multi { border-radius: 12px; box-shadow: 0 0 0 3px #6366f1, 8px 8px 0 #f59e0b, -4px -4px 10px rgba(16, 185, 129, 0.6); }
      .p-inset { border: 2px solid #334155; border-radius: 10px; box-shadow: inset 0 4px 8px rgba(0, 0, 0, 0.5), inset 0 0 0 4px #ef4444; }
      .p-outline-solid { outline: 3px solid #2563eb; outline-offset: 4px; }
      .p-outline-dashed { outline: 2px dashed #dc2626; outline-offset: 2px; }
      .p-outline-dotted { outline: 4px dotted #059669; }
      .p-outline-round { border-radius: 12px; outline: 2px solid #7c3aed; outline-offset: 3px; }
      .p-text { font-size: 22px; line-height: 50px; color: #1e293b; background-color: transparent; text-shadow: 2px 2px 3px rgba(0, 0, 0, 0.5), -1px -1px 0 #f59e0b; }
      .p-radial { background-image: radial-gradient(circle at 30% 40%, #fde68a, #f97316 60%, #7c2d12); }
      .p-radial-ellipse { background-image: radial-gradient(closest-side, #a5b4fc, #312e81); }
      .p-conic { border-radius: 50%; width: 50px; background-image: conic-gradient(from 45deg, #ef4444, #f59e0b, #10b981, #3b82f6, #ef4444); }
      .p-dot { width: 24px; height: 24px; margin: 13px 28px; border-radius: 12px; background-color: #0f766e; }
      .p-blur { filter: blur(3px); }
      .p-fill { background-image: linear-gradient(90deg, #ef4444, #22c55e 50%, #3b82f6); }
      .p-bright { filter: brightness(1.4); }
      .p-contrast { filter: contrast(1.8); }
      .p-gray { filter: grayscale(1); }
      .p-opacity { filter: opacity(0.5); }
      .p-saturate { filter: saturate(3); }
      .p-drop { background-color: transparent; filter: drop-shadow(4px 4px 4px rgba(0, 0, 0, 0.5)); }
      .p-clip { overflow: hidden; box-shadow: 0 6px 10px rgba(0, 0, 0, 0.4); }
      .p-big { width: 120px; height: 80px; background-color: #f472b6; }
      .p-moved { opacity: 0.8; box-shadow: 4px 4px 0 #0ea5e9; outline: 2px solid #f43f5e; }
      .p-plain { background-color: transparent; }
      .p-bgclip-span { border: 4px solid transparent; background: red; background-clip: padding-box; }
      .p-bgclip-unequal { border-style: solid; border-color: #1e3a8a; border-width: 2px 8px; border-radius: 10px; background-color: #ef4444; background-clip: padding-box; }
      .p-sr { position: relative; }
      .p-sr-label { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; white-space: nowrap; border-width: 0; }
    </style>
  </main>
}
