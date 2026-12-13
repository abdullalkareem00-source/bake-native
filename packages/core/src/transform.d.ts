/** A `style.transform` value built from numbers; its CSS text wherever a string is expected. */
export declare class Transform {
  /** Appends `translate(<x>px, <y>px)`. */
  translate(x: number, y?: number): this;
  /** Appends `scale(<x>)`, or `scale(<x>, <y>)` when they differ. */
  scale(x: number, y?: number): this;
  /** Appends `rotate(<deg>deg)`. */
  rotate(deg: number): this;
  /** The CSS text (`none` without functions). */
  toString(): string;
  toJSON(): string;
}

/** A new, empty transform (`none`); chain `translate` / `rotate` / `scale` onto it. */
export declare function transform(): Transform;
