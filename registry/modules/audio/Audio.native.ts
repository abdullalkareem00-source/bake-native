// Audio: audio playback, seeking, volume control, looping, live status events, and recording.
//
//   import { Audio } from '../native/audio/Audio.native';
//   await Audio.load('https://example.com/track.mp3', { isLooping: true, volume: 0.8 });
//   await Audio.play();
//   const stop = Audio.onStatusUpdate((s) => console.log(s.positionSeconds, s.durationSeconds));
//
// The spec for Audio.swift (iOS and macOS: AVFoundation AVPlayer / AVAudioRecorder), Audio.kt
// (Android: MediaPlayer / MediaRecorder), audio.rs (Windows: winmm MCI) and Audio.web.ts.
import { NativeModuleRegistry, type NativeModule, type Unsubscribe } from '@bake-native/core';

/** Current playback state of the audio player. */
export interface AudioStatus {
  /** Whether an audio source is currently loaded. */
  isLoaded: boolean;
  /** Whether playback is actively running. */
  isPlaying: boolean;
  /** Current playback position in seconds. */
  positionSeconds: number;
  /** Total duration in seconds (0 when unknown or unloaded). */
  durationSeconds: number;
  /** Output volume from 0.0 to 1.0. */
  volume: number;
  /** Whether playback loops automatically at the end. */
  isLooping: boolean;
}

/** Optional playback configuration passed to `load`. */
export interface AudioPlayOptions {
  /** Whether playback should loop when reaching the end. */
  isLooping?: boolean;
  /** Initial output volume from 0.0 to 1.0. */
  volume?: number;
}

/** Output file URI and duration of a finished recording. */
export interface AudioRecordingResult {
  /** Local file URI (or blob URL on web) of the recorded audio. */
  uri: string;
  /** Recorded duration in seconds. */
  durationSeconds: number;
}

/**
 * Audio playback and microphone recording.
 * @throws E_ARGUMENT invalid URI or out-of-range parameter
 * @throws E_PERMISSION microphone permission was denied
 * @throws E_UNAVAILABLE audio playback or recording is unavailable on this host
 * @throws E_FAILED playback or recording failed
 */
export interface Audio extends NativeModule {
  /** Loads an audio file or remote URL into the player. */
  load(uri: string, options?: AudioPlayOptions): Promise<AudioStatus>;
  /** Releases loaded player resources and resets `isLoaded` to `false`. */
  unload(): Promise<void>;
  /** Starts or resumes playback of the loaded audio source. */
  play(): Promise<void>;
  /** Pauses playback at the current position. */
  pause(): Promise<void>;
  /** Stops playback and resets position to the start. */
  stop(): Promise<void>;
  /** Seeks playback to the given position in seconds (must be finite and >= 0). */
  seek(seconds: number): Promise<void>;
  /** Sets player output volume in [0, 1]. */
  setVolume(volume: number): Promise<void>;
  /** Returns the current playback status snapshot. */
  getStatus(): Promise<AudioStatus>;
  /**
   * Starts recording audio from the microphone; call `stopRecording()` to retrieve the recorded URI and duration.
   * @permission microphone
   */
  startRecording(): Promise<void>;
  /** Stops the active recording and resolves with the recorded URI and duration. */
  stopRecording(): Promise<AudioRecordingResult>;
  /** Emits periodic playback status updates while subscribed. */
  onStatusUpdate(listener: (status: AudioStatus) => void): Unsubscribe;
}

export const Audio = /* @__PURE__ */ NativeModuleRegistry.getEnforcing<Audio>('Audio');

declare module '@bake-native/core' {
  interface NativeModules {
    Audio: Audio;
  }
}
