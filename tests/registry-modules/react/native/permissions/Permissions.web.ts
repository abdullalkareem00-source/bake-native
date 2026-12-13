// Permissions on the web: navigator.permissions.query, Notification.permission, and graceful
// fallbacks for capabilities not exposed to browsers. Spec: Permissions.native.ts.
import { registerWebModule } from '@bake-native/core';
import type { PermissionName, Permissions, PermissionState } from './Permissions.native';

function mapWebState(state: string | undefined): PermissionState {
  switch (state) {
    case 'granted':
      return 'granted';
    case 'denied':
      return 'denied';
    case 'prompt':
    case 'default':
      return 'undetermined';
    default:
      return 'undetermined';
  }
}

async function queryBrowserPermission(descriptorName: string): Promise<PermissionState | null> {
  const perms = globalThis.navigator?.permissions;
  if (!perms || typeof perms.query !== 'function') return null;
  try {
    const result = await perms.query({ name: descriptorName as globalThis.PermissionName });
    return mapWebState(result?.state);
  } catch {
    return null;
  }
}

async function getStatus(name: PermissionName): Promise<PermissionState> {
  switch (name) {
    case 'notifications': {
      const notif = (globalThis as { Notification?: { permission?: string } }).Notification;
      if (notif?.permission) return mapWebState(notif.permission);
      return (await queryBrowserPermission('notifications')) ?? 'restricted';
    }
    case 'camera':
      return (await queryBrowserPermission('camera')) ?? 'undetermined';
    case 'microphone':
      return (await queryBrowserPermission('microphone')) ?? 'undetermined';
    case 'location':
    case 'locationAlways':
      return (await queryBrowserPermission('geolocation')) ?? 'undetermined';
    case 'photos':
      // Browsers grant access per file-picker gesture without a persistent photos permission.
      return 'granted';
    case 'biometrics':
      return typeof globalThis.PublicKeyCredential === 'function' ? 'undetermined' : 'restricted';
    case 'contacts':
    case 'calendars':
    case 'bluetooth':
      return 'restricted';
  }
}

const web: Permissions = {
  async status(name) {
    return getStatus(name);
  },

  async request(name) {
    switch (name) {
      case 'notifications': {
        const notif = (globalThis as { Notification?: { requestPermission?: () => Promise<string> } }).Notification;
        if (typeof notif?.requestPermission === 'function') {
          try {
            return mapWebState(await notif.requestPermission());
          } catch {
            return 'denied';
          }
        }
        return 'restricted';
      }
      case 'camera':
      case 'microphone': {
        const mediaDevices = globalThis.navigator?.mediaDevices;
        if (typeof mediaDevices?.getUserMedia !== 'function') return 'restricted';
        try {
          const stream = await mediaDevices.getUserMedia(name === 'camera' ? { video: true } : { audio: true });
          for (const track of stream.getTracks()) track.stop();
          return 'granted';
        } catch (err) {
          const errName = (err as { name?: string } | null)?.name;
          if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') return 'denied';
          return 'restricted';
        }
      }
      case 'location':
      case 'locationAlways': {
        const geo = globalThis.navigator?.geolocation;
        if (typeof geo?.getCurrentPosition !== 'function') return 'restricted';
        return new Promise<PermissionState>((resolve) => {
          geo.getCurrentPosition(
            () => resolve('granted'),
            (err) => resolve(err?.code === 1 ? 'denied' : 'restricted'),
            { timeout: 10_000 },
          );
        });
      }
      default:
        return getStatus(name);
    }
  },

  async canAskAgain(name) {
    if (
      name === 'biometrics' ||
      name === 'photos' ||
      name === 'contacts' ||
      name === 'calendars' ||
      name === 'bluetooth'
    ) {
      return false;
    }
    const state = await getStatus(name);
    return state === 'undetermined';
  },
};

registerWebModule('Permissions', web);
