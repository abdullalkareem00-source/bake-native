// parity5: the built-in <video> against Chrome, as the first frame shows it (bake_core::media).
// No src: nothing plays on any target, so every box shows what the core draws: the poster (a
// bundle asset, through the image pipeline) with object-fit / object-position, clipped with
// border-radius, border and padding; or the empty box. Sizes: the poster's natural size and
// ratio, the width / height attributes, CSS sizes, and Chrome's 300 x 150 default (no ratio).
// Built only into the `video` variant (tests/e2e/parity5/variants.ts), which shows it first.
// The last two rows are controls: <img> twins of posters above (same box, style and image;
// object-fit contain is <video>'s default). A difference both show is the host's image path;
// one only the poster shows is the <video> path.
export function Video() @{
  <main class="demo vid-demo">
    <h2 class="demo-title">Video</h2>
    <div class="vid-row">
      <video class="vid" poster="./images/photo.png" />
      <video class="vid" poster="./images/photo.png" width="60" />
      <video class="vid" poster="./images/photo.png" width="90" height="30" />
    </div>
    <div class="vid-row">
      <video class="vid vfit" poster="./images/photo.png" />
      <video class="vid vfit cover" poster="./images/photo.png" />
      <video class="vid vfit fill" poster="./images/photo.png" />
      <video class="vid vfit none pos" poster="./images/photo.png" />
    </div>
    <div class="vid-row">
      <video class="vid round" poster="./images/photo.png" />
      <video class="vid vfit cover top-left" poster="./images/tile.png" />
    </div>
    <div class="vid-row">
      <video class="vid" width="120" />
      <video class="vid" height="40" />
    </div>
    <div class="vid-narrow">
      <video class="vid fluid" poster="./images/photo.png" />
    </div>
    <div class="vid-row">
      <img class="vid contain" src="./images/photo.png" width="90" height="30" alt="twin 90x30" />
      <img class="vid round" src="./images/photo.png" alt="twin round" />
      <img class="vid vfit cover top-left" src="./images/tile.png" alt="twin tile" />
    </div>
    <div class="vid-narrow">
      <img class="vid fluid" src="./images/photo.png" alt="twin fluid" />
    </div>
    <style>
      .vid-demo { gap: 8px; }
      .vid-row { display: flex; gap: 6px; align-items: flex-start; flex-wrap: wrap; }
      .vid { display: block; background-color: #e0e0e0; }
      .vfit { width: 64px; height: 64px; }
      .contain { object-fit: contain; }
      .cover { object-fit: cover; }
      .fill { object-fit: fill; }
      .none { object-fit: none; }
      .pos { object-position: right 6px bottom 4px; }
      .top-left { object-position: left top; }
      .round { width: 100px; height: 48px; object-fit: cover; border-radius: 14px; border: 3px solid #37474f; padding: 2px; background-color: #ffe082; }
      .vid-narrow { width: 90px; background-color: #f3e5f5; }
      .fluid { max-width: 100%; }
    </style>
  </main>
}
