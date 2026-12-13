import type { PushNotificationPreferences } from "codex-relay/api-schema";
import {
  getPushNotificationSettings,
  registerPushNotifications,
  unregisterPushNotifications,
} from "./codex-relay-api";
import {
  defaultPushNotificationPreferences,
  getExpoPushToken,
  hasCompletedInitialPushNotificationRegistration,
  markInitialPushNotificationRegistrationCompleted,
  onPushTokenChange,
  PushNotificationPermissionDeniedError,
  pushNotificationPlatform,
} from "./push-notifications";

// A token exchange can finish after a newer token, a settings change, or sign-out.
let revision = 0;

export async function savePushPreferences(preferences: PushNotificationPreferences) {
  ++revision;
  markInitialPushNotificationRegistrationCompleted();
  if (!preferences.actionRequired && !preferences.turnTerminal)
    return unregisterPushNotifications();
  return registerPushNotifications({
    expoPushToken: await getExpoPushToken(),
    platform: pushNotificationPlatform(),
    preferences,
  });
}

export function watchPushRegistration() {
  async function sync() {
    const current = ++revision;
    try {
      const settings = await getPushNotificationSettings();
      if (revision !== current) return;
      if (!settings.registered && hasCompletedInitialPushNotificationRegistration()) return;
      const expoPushToken = await getExpoPushToken();
      if (revision !== current) return;
      await registerPushNotifications({
        expoPushToken,
        platform: pushNotificationPlatform(),
        preferences: settings.registered
          ? settings.preferences
          : defaultPushNotificationPreferences,
      });
      if (revision === current) markInitialPushNotificationRegistrationCompleted();
    } catch (error) {
      if (revision === current && error instanceof PushNotificationPermissionDeniedError) {
        markInitialPushNotificationRegistrationCompleted();
      }
    }
  }
  const stop = onPushTokenChange(sync);
  void sync();
  return () => {
    ++revision;
    stop();
  };
}
