import { useEffect, useRef } from 'octane';

// parity5: the top layer (Popover API) and CSS anchor positioning, shown by JS right after the
// first render (so the variant is `hydratedOnly`: the snapshot frame has them closed). A menu
// anchored below a trigger inside a clipping, z-index 1, transformed box (the top layer takes it
// out of all three) and above a z-index 9999 box; a popover anchored to a trigger fixed at the
// bottom of the viewport, which flips above it (position-try-fallbacks: flip-block) and gets the
// trigger's width (anchor-size); a popover nobody positioned (the UA style: centered,
// shrink-to-fit, a border, padding, canvas colors) over a translucent ::backdrop. The pastel boxes
// set a dark text colour: the dark scheme's light text on them has almost no contrast, and the text
// check cannot judge glyphs with nothing to measure (ink 46 under the backdrop). Manual popovers,
// so showing one does not close another. Built only into the app-overlay variant.

export function Overlay() @{
  const menu = useRef(null);
  const flip = useRef(null);
  const center = useRef(null);
  useEffect(() => {
    menu.current?.showPopover();
    flip.current?.showPopover();
    center.current?.showPopover();
  }, []);
  <main class="demo overlay-demo">
    <h2 class="demo-title">Top layer</h2>
    <div class="ov-clip">
      <div class="ov-trigger" data-testid="ov-trigger">Menu trigger</div>
      <div popover="manual" ref={menu} class="ov-menu" data-testid="ov-menu">
        <div class="ov-item">Anchored below its trigger</div>
        <div class="ov-item">Out of the clip, above z 9999</div>
      </div>
    </div>
    <div class="ov-high" data-testid="ov-high">z-index 9999</div>
    <div class="ov-page" data-testid="ov-page">Page content under the backdrop</div>
    <div class="ov-bottom" data-testid="ov-bottom">Fixed trigger</div>
    <div popover="manual" ref={flip} class="ov-flip" data-testid="ov-flip">Flipped above, as wide as the trigger</div>
    <div popover="manual" ref={center} class="ov-center" data-testid="ov-center">Centered popover</div>
    <style>
      .overlay-demo { gap: 12px; }
      .ov-clip { position: relative; z-index: 1; overflow: hidden; transform: translateX(0px); width: 300px; height: 44px; background-color: #f2f2f7; }
      .ov-trigger { anchor-name: --ov-menu; margin: 6px 0 0 16px; width: 120px; height: 32px; font-size: 13px; background-color: #e8f0fe; }
      .ov-menu { inset: auto; margin: 0; padding: 4px; border: 1px solid #c7c7cc; position-anchor: --ov-menu;
        top: calc(anchor(bottom) + 4px); left: anchor(left); width: 200px; font-size: 12px; color: #1d1d1f; background-color: #ffffff; }
      .ov-item { height: 28px; }
      .ov-high { position: relative; z-index: 9999; width: 160px; height: 60px; margin-left: 120px; font-size: 12px; color: #1d1d1f; background-color: #fde2e1; }
      .ov-page { width: 300px; height: 60px; font-size: 12px; color: #1d1d1f; background-color: #d7f5dd; }
      .ov-bottom { anchor-name: --ov-flip; position: fixed; left: 24px; bottom: 16px; width: 180px; height: 36px; font-size: 12px; color: #1d1d1f; background-color: #fff3b0; }
      .ov-flip { inset: auto; margin: 0; padding: 0; border: 0; position-anchor: --ov-flip; top: calc(anchor(bottom) + 6px); left: anchor(left);
        width: anchor-size(width); height: 48px; position-try-fallbacks: flip-block; font-size: 12px; color: #1d1d1f; background-color: #e5e5ea; }
      .ov-center { font-size: 14px; }
      .ov-center::backdrop { background-color: rgba(0, 0, 0, 0.2); }
    </style>
  </main>
}
