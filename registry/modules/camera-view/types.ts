import type {
  BarcodeScannedEvent,
  CameraErrorEvent,
  CameraFacing,
  CameraPermissionEvent,
  CameraPermissionStatus,
  CameraReadyEvent,
} from './CameraView.native';

export type {
  BarcodeScannedEvent,
  CameraErrorEvent,
  CameraFacing,
  CameraPermissionEvent,
  CameraPermissionStatus,
  CameraReadyEvent,
};

export interface CameraViewProps {
  /** Optional CSS / Tailwind class name. */
  readonly className?: string;
  /** Optional native identifier. */
  readonly nativeID?: string;
  /** Optional test identifier (`data-testid` on web, `testID` on native). */
  readonly testID?: string;
  /** Optional accessibility label. */
  readonly accessibilityLabel?: string;
  /** Whether the camera preview and scanner are active. Defaults to `true`. */
  readonly active?: boolean;
  /** Barcode formats to scan on native hosts. Defaults to `['qr']`. */
  readonly barcodeTypes?: readonly string[];
  /** Lens facing direction (`'back'` or `'front'`). Defaults to `'back'`. */
  readonly facing?: CameraFacing;
  /** Trigger permission request when status is `'undetermined'`. */
  readonly requestPermission?: boolean;
  /** Invoked when a barcode / QR code is scanned. */
  readonly onBarcodeScanned?: (event: BarcodeScannedEvent) => void;
  /** Invoked when the camera session encounters an error. */
  readonly onError?: (event: CameraErrorEvent) => void;
  /** Invoked when camera permission state updates. */
  readonly onPermissionChange?: (event: CameraPermissionEvent) => void;
  /** Invoked when the camera preview becomes ready. */
  readonly onReady?: (event: CameraReadyEvent) => void;
}
