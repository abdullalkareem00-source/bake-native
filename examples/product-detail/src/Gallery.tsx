import { useRef, useState } from 'react';

export function Gallery({ preview, images = [] }: { preview: string; images?: string[] }) {
  const [index, setIndex] = useState(0);
  const start = useRef<number | null>(null);
  const move = (step: number) => setIndex((i) => (i + step + images.length) % images.length);

  return (
    <div className="gallery">
      <div
        className="hero"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          start.current = event.clientX;
        }}
        onPointerCancel={() => {
          start.current = null;
        }}
        onPointerUp={(event) => {
          if (start.current === null) return;
          const dx = event.clientX - start.current;
          start.current = null;
          if (images.length > 1 && Math.abs(dx) > 40) move(dx < 0 ? 1 : -1);
        }}
      >
        <img className="photo" src={images[index] ?? preview} alt="Product photo" />
      </div>
      {images.length > 1 && (
        <div className="controls">
          <button onClick={() => move(-1)}>Previous</button>
          <p>{`${index + 1} / ${images.length}`}</p>
          <button onClick={() => move(1)}>Next</button>
        </div>
      )}
    </div>
  );
}
