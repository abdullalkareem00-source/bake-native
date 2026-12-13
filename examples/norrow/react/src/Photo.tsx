import { PHOTOS } from './photos.js';

/** A product's photo, filling its tile (global `.photo`: cover, clipped by the tile's radius). */
export function Photo({ art, alt }: { art: string; alt?: string }) {
  return <img className="photo" src={PHOTOS[art as keyof typeof PHOTOS]} alt={alt ?? ''} />;
}
