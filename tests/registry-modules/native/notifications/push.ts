import { NativeModuleRegistry } from '@bake-native/core';
import type { DevicePushToken, Notifications } from './Notifications.native';

export interface PushServiceAdapter {
  getPushToken(device: DevicePushToken): Promise<string>;
}

export function createPushNotifications({ provider }: { provider: PushServiceAdapter }) {
  return {
    async getPushToken() {
      const notifications = NativeModuleRegistry.get<Notifications>('Notifications');
      const device = await notifications?.getDevicePushToken();
      if (!device) throw new Error('Device push registration is unavailable in this build.');
      return provider.getPushToken(device);
    },
  };
}
