// The React version of ../src/Skeleton.tsrx. Skeleton screens: grey blocks in the shape of the
// content they stand in for, with a light band sweeping across them (a transform keyframe, run by
// the compositor). The rules live in styles.css (.sk ...).

/** One block. `w` a CSS length (default 100%), `h` in px, `r` a radius. */
export function Sk({ w, h, r }: { w?: string; h: number; r?: string }) {
  return (
    <div className="sk" style={{ width: w ?? '100%', height: h + 'px', borderRadius: r ?? '8px' }}>
      <div className="sk-shine"></div>
    </div>
  );
}

const range = (n: number) => Array.from({ length: n }, (_, k) => k);

/** A grid of product cards: a square picture, a name, a price. */
export function GridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="sk-grid" aria-label="Loading products">
      {range(count).map((i) => (
        <div className="sk-col" key={i}>
          <Sk h={164} r="12px" />
          <Sk w={i % 2 ? '70%' : '84%'} h={14} />
          <Sk w="52%" h={12} />
          <Sk w="32%" h={14} />
        </div>
      ))}
    </div>
  );
}

/** List rows: a picture, two lines, a price on the right. */
export function RowSkeletons({ count = 6 }: { count?: number }) {
  return (
    <div className="sk-rows" aria-label="Loading products">
      {range(count).map((i) => (
        <div className="sk-row" key={i}>
          <Sk w="64px" h={64} r="12px" />
          <div className="sk-col" style={{ flex: 1 }}>
            <Sk w={i % 2 ? '60%' : '72%'} h={14} />
            <Sk w={i % 3 ? '44%' : '52%'} h={12} />
          </div>
          <div className="sk-side">
            <Sk w="48px" h={14} />
            <Sk w="32px" h={12} />
          </div>
        </div>
      ))}
    </div>
  );
}
