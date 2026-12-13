// Network on the web: navigator.onLine, Network Information API (where supported), and
// window online/offline events. Spec: Network.native.ts.
import { registerWebModule } from '@bake-native/core';
import type { Network, NetworkState, NetworkType } from './Network.native';

interface WebConnection {
  type?: string;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

function getConnection(): WebConnection | undefined {
  return (globalThis.navigator as (Navigator & { connection?: WebConnection }) | undefined)?.connection;
}

function readState(): NetworkState {
  const isConnected = globalThis.navigator?.onLine ?? true;
  if (!isConnected) {
    return { isConnected: false, isInternetReachable: false, connectionType: 'none' };
  }
  const rawType = getConnection()?.type;
  let connectionType: NetworkType = 'unknown';
  if (rawType === 'wifi') connectionType = 'wifi';
  else if (rawType === 'cellular') connectionType = 'cellular';
  else if (rawType === 'ethernet') connectionType = 'ethernet';
  else if (rawType === 'none') connectionType = 'none';
  else if (rawType) connectionType = 'other';
  return {
    isConnected: true,
    isInternetReachable: true,
    connectionType,
  };
}

const web: Network = {
  async getState() {
    return readState();
  },
  onChange(emit) {
    const notify = () => emit(readState());
    globalThis.addEventListener?.('online', notify);
    globalThis.addEventListener?.('offline', notify);
    const conn = getConnection();
    conn?.addEventListener?.('change', notify);
    return () => {
      globalThis.removeEventListener?.('online', notify);
      globalThis.removeEventListener?.('offline', notify);
      conn?.removeEventListener?.('change', notify);
    };
  },
};

registerWebModule('Network', web);
