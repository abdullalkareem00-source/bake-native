export interface FirstFrame {
  frames: number;
  fps: number;
  /** First frame that differs from the first one (the list reacting to the tap); -1: none. */
  tapFrame: number;
  /** First frame of the new screen's content (not blank, far from the list over most of the
   *  area's height, so not the tapped row's highlight); -1: none. */
  contentFrame: number;
  /** Flat frames (white or one color) between the tap and the content. */
  blankFrames: number;
  /** The gray level of the first blank frames (255: white). */
  blankLevels: number[];
  tapToContentMs: number | null;
  /** Frames from the content on that differ from the last frame (another screen first). */
  jumpFrames: number;
}
export function analyzeFirstFrame(
  video: string,
  options?: {
    fps?: number;
    afterMs?: number;
    top?: number;
    bottom?: number;
    blank?: number;
    content?: number;
    band?: number;
  },
): FirstFrame;
export function changedBand(a: Uint8Array, b: Uint8Array, y0: number, y1: number): number;
export function grayFrames(video: string, fps?: number): Uint8Array[];
