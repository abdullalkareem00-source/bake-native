import { useEffect, useRef } from 'react';
import type { ViewProps } from '@bake-native/react';
import type { CameraViewProps as CameraViewBaseProps } from './types';

export type CameraViewProps = ViewProps & CameraViewBaseProps;

/**
 * Web implementation of `CameraView` using `navigator.mediaDevices.getUserMedia`
 * and `BarcodeDetector` (when supported by the browser).
 */
export function CameraView({
  active = true,
  facing = 'back',
  onBarcodeScanned,
  onError,
  onPermissionChange,
  onReady,
  testID,
}: CameraViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const onScanRef = useRef(onBarcodeScanned);
  const onPermRef = useRef(onPermissionChange);
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);
  onScanRef.current = onBarcodeScanned;
  onPermRef.current = onPermissionChange;
  onReadyRef.current = onReady;
  onErrorRef.current = onError;

  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      onPermRef.current?.({ granted: false, status: 'denied', canAskAgain: false });
      return;
    }
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: facing === 'front' ? 'user' : 'environment' } })
      .then((media) => {
        if (cancelled) {
          for (const track of media.getTracks()) track.stop();
          return;
        }
        stream = media;
        onPermRef.current?.({ granted: true, status: 'granted', canAskAgain: true });
        if (videoRef.current) {
          videoRef.current.srcObject = media;
          void videoRef.current.play().catch(() => undefined);
        }
        onReadyRef.current?.({ facing });
        const BarcodeDetectorCtor = (globalThis as Record<string, any>).BarcodeDetector;
        if (typeof BarcodeDetectorCtor === 'function') {
          const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
          timer = setInterval(async () => {
            const el = videoRef.current;
            if (!el || el.readyState < 2) return;
            try {
              const codes = await detector.detect(el);
              if (Array.isArray(codes) && codes.length > 0 && typeof codes[0]?.rawValue === 'string') {
                onScanRef.current?.({ type: 'qr', data: codes[0].rawValue });
              }
            } catch {
              // Ignore transient frame decode errors.
            }
          }, 300);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          onPermRef.current?.({ granted: false, status: 'denied', canAskAgain: false });
          onErrorRef.current?.({ message: err instanceof Error ? err.message : 'Camera access denied' });
        }
      });

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      if (stream) {
        for (const track of stream.getTracks()) track.stop();
      }
    };
  }, [active, facing]);

  return (
    <video
      autoPlay
      data-testid={testID}
      muted
      playsInline
      ref={videoRef}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        backgroundColor: '#000000',
      }}
    />
  );
}
