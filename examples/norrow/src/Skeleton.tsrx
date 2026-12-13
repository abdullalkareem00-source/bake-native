// Skeleton screens: grey blocks in the shape of the content they stand in for, with a light band
// sweeping across them (a transform keyframe, run by the compositor). Shown while a screen loads
// after a tab change and while the catalog refreshes. The rules live in styles.css (.sk ...).

/** One block. `w` a CSS length (default 100%), `h` in px, `r` a radius. */
export function Sk(props) @{
  <div class="sk" style={{ width: props.w ?? '100%', height: props.h + 'px', borderRadius: props.r ?? '8px' }}>
    <div class="sk-shine"></div>
  </div>
}

/** A grid of product cards: a square picture, a name, a price. */
export function GridSkeleton(props) @{
  <div class="sk-grid" aria-label="Loading products">
    @for (const i of Array.from({ length: props.count ?? 4 }, (_, k) => k); key i) {
      // The blocks are <Sk>'s markup written out: a component inside a row would mount every
      // row node by node instead of as one template run.
      <div class="sk-col">
        <div class="sk" style={{ width: '100%', height: '164px', borderRadius: '12px' }}><div class="sk-shine"></div></div>
        <div class="sk" style={{ width: i % 2 ? '70%' : '84%', height: '14px', borderRadius: '8px' }}><div class="sk-shine"></div></div>
        <div class="sk" style={{ width: '52%', height: '12px', borderRadius: '8px' }}><div class="sk-shine"></div></div>
        <div class="sk" style={{ width: '32%', height: '14px', borderRadius: '8px' }}><div class="sk-shine"></div></div>
      </div>
    }
  </div>
}

/** List rows: a picture, two lines, a price on the right. */
export function RowSkeletons(props) @{
  <div class="sk-rows" aria-label="Loading products">
    @for (const i of Array.from({ length: props.count ?? 6 }, (_, k) => k); key i) {
      // <Sk>'s markup written out, as in GridSkeleton.
      <div class="sk-row">
        <div class="sk" style={{ width: '64px', height: '64px', borderRadius: '12px' }}><div class="sk-shine"></div></div>
        <div class="sk-col" style={{ flex: 1 }}>
          <div class="sk" style={{ width: i % 2 ? '60%' : '72%', height: '14px', borderRadius: '8px' }}><div class="sk-shine"></div></div>
          <div class="sk" style={{ width: i % 3 ? '44%' : '52%', height: '12px', borderRadius: '8px' }}><div class="sk-shine"></div></div>
        </div>
        <div class="sk-side">
          <div class="sk" style={{ width: '48px', height: '14px', borderRadius: '8px' }}><div class="sk-shine"></div></div>
          <div class="sk" style={{ width: '32px', height: '12px', borderRadius: '8px' }}><div class="sk-shine"></div></div>
        </div>
      </div>
    }
  </div>
}
