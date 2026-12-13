import type { NativeView } from '@bake-native/core';

export type CameraFacing = 'back' | 'front';

export interface BarcodeScanEvent {
  data: string;
  format: string;
}

export interface CameraError {
  code: string;
  message: string;
}

/**
 * Live camera preview and capture view: AVCaptureSession on iOS / macOS, CameraX on Android, MediaCapture on Windows, and MediaDevices getUserMedia on the web.
 * @role region
 * @size 320 240
 * @permission camera
 */
export interface CameraView extends NativeView {
  /**
   * Which physical camera lens to open.
   * @default 'back'
   */
  facing?: CameraFacing;
  /**
   * Enable the camera torch / flashlight while previewing.
   * @default false
   */
  torch?: boolean;
  /**
   * Normalized digital zoom level from 0 (no zoom) to 1 (maximum zoom).
   * @default 0
   */
  zoom?: number;
  /**
   * Enable continuous barcode and QR code detection on preview frames.
   * @default false
   */
  barcodeScanning?: boolean;
  /**
   * Keep the camera capture session running.
   * @default true
   */
  active?: boolean;
  /** Camera preview session is ready and producing frames. */
  onCameraReady(): void;
  /**
   * A barcode or QR code was detected in the camera preview.
   * @throttle 300
   */
  onBarcodeScanned(event: BarcodeScanEvent): void;
  /** The camera failed to initialize, capture, or obtain permission. */
  onCameraError(event: CameraError): void;
  /** Capture a still photo at the given JPEG quality (0 to 1) and return its URI or data URL. */
  takePhoto(quality: number): Promise<string>;
  /** Begin video recording into a temporary file. */
  startRecording(): Promise<void>;
  /** Stop the active video recording and return the recorded clip URI. */
  stopRecording(): Promise<string>;
}
