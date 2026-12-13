import type { NativeView } from '@bake-native/core';

export type LottieResizeMode = 'contain' | 'cover' | 'center';

export interface LottieError {
  code: string;
  message: string;
}

/**
 * Vector animation player for Lottie JSON assets: lottie-ios on iOS / macOS, lottie-android on Android, Lottie-Windows on Windows, and a web playback element on the web.
 * @role img
 * @size 200 200
 */
export interface LottieView extends NativeView {
  /** Animation asset URI (asset://<file>, https: URL, or inline Lottie JSON string). */
  source?: string;
  /**
   * Automatically start playback once the animation loads.
   * @default false
   */
  autoPlay?: boolean;
  /**
   * Repeat playback continuously after reaching the end.
   * @default true
   */
  loop?: boolean;
  /**
   * Playback speed multiplier (negative values play in reverse).
   * @default 1
   */
  speed?: number;
  /**
   * Controlled normalized playback progress from 0 to 1.
   * @default 0
   */
  progress?: number;
  /**
   * How the animation scales within its layout box.
   * @default 'contain'
   */
  resizeMode?: LottieResizeMode;
  /** The Lottie animation asset finished loading and parsing. */
  onLoad(): void;
  /** Playback reached the end of the animation (not fired while looping). */
  onFinish(): void;
  /** The Lottie animation failed to load or decode. */
  onError(event: LottieError): void;
  /** Start or resume playback. */
  play(): Promise<void>;
  /** Pause playback at the current frame. */
  pause(): Promise<void>;
  /** Stop playback and rewind to the initial frame. */
  reset(): Promise<void>;
  /** Seek immediately to a normalized progress value from 0 to 1. */
  seek(progress: number): Promise<void>;
}
