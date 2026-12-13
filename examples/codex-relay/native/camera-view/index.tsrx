import { defineCustomView } from '@bake-native/octane';

export const CameraView = defineCustomView({
  name: 'CameraView',
  serializePayload: (props) => ({
    active: props.active ?? true,
    facing: props.facing ?? 'back',
    barcodeTypes: props.barcodeTypes ?? ['qr'],
    requestPermission: props.requestPermission ?? false,
  }),
  onEvent: (ev, props) => {
    const detail = (ev.detail ?? {}) as Record<string, unknown>;
    if (ev.type === 'permission') {
      const granted = Boolean(detail.granted);
      props.onPermissionChange?.({
        granted,
        status: detail.status ?? (granted ? 'granted' : 'denied'),
        canAskAgain: detail.canAskAgain !== false,
      });
    } else if (ev.type === 'barcodeScanned' && typeof detail.data === 'string') {
      props.onBarcodeScanned?.({
        type: typeof detail.type === 'string' ? detail.type : 'qr',
        data: detail.data,
      });
    } else if (ev.type === 'ready') {
      props.onReady?.({ facing: detail.facing === 'front' ? 'front' : 'back' });
    } else if (ev.type === 'error' && typeof detail.message === 'string') {
      props.onError?.({ message: detail.message });
    }
  },
});
