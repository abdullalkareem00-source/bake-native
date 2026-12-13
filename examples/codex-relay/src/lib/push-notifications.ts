import { NativeModuleRegistry, Platform } from "@bake-native/react";
import type { PushNotificationPreferences } from "codex-relay/api-schema";
import type { NotificationPayload, Notifications } from "../../native/notifications/Notifications.native";
import type { Permissions } from "../../native/permissions/Permissions.native";

import { createPushNotifications } from "../../native/notifications/push";
import { ExpoPushServiceAdapter } from "../../native/notifications/expo-push-service";
import { codexRelayStorage } from "./codex-relay-server-url-storage";

const initialPushNotificationRegistrationStorageKey =
  "codex-relay.initial-push-notification-registration-completed";

export const defaultPushNotificationPreferences: PushNotificationPreferences = {
  actionRequired: true,
  includeRemainingUsage: false,
  turnTerminal: true,
};

export class PushNotificationPermissionDeniedError extends Error {
  constructor() {
    super("Notifications are not allowed for Codex Relay.");
    this.name = "PushNotificationPermissionDeniedError";
  }
}

const push = createPushNotifications({
  provider: ExpoPushServiceAdapter({ projectId: "6659e28f-2ac7-4055-8f56-7b4ca5e65847" }),
});

export function supportsPushNotifications() {
  return (Platform.OS === "android" || Platform.OS === "ios") &&
    NativeModuleRegistry.get("Notifications") !== null &&
    NativeModuleRegistry.get("Permissions") !== null;
}

export async function getExpoPushToken() {
  if (!supportsPushNotifications()) {
    throw new Error("Push notifications are not enabled in this build.");
  }
  const state = await NativeModuleRegistry.getEnforcing<Permissions>("Permissions").request("notifications");
  if (state !== "granted") throw new PushNotificationPermissionDeniedError();
  return push.getPushToken();
}

export function onPushTokenChange(refresh: () => void) {
  return NativeModuleRegistry.getEnforcing<Notifications>("Notifications").onTokenChange(refresh);
}

export function onNotificationThread(open: (threadId: string) => void) {
  let active = true;
  const receive = (response: NotificationPayload) => {
    const threadId = notificationResponseThreadId(response);
    if (active && threadId) open(threadId);
  };
  let receivedTap = false;
  const notifications = NativeModuleRegistry.getEnforcing<Notifications>("Notifications");
  const stop = notifications.onResponse((response) => {
    receivedTap = true;
    receive(response);
  });
  void notifications.getInitialResponse().then((response) => {
    if (response && !receivedTap) receive(response);
  });
  return () => {
    active = false;
    stop();
  };
}

export function hasCompletedInitialPushNotificationRegistration() {
  return codexRelayStorage.getBoolean(initialPushNotificationRegistrationStorageKey) ?? false;
}

export function markInitialPushNotificationRegistrationCompleted() {
  codexRelayStorage.set(initialPushNotificationRegistrationStorageKey, true);
}

export function notificationResponseThreadId(response: NotificationPayload) {
  const threadId = response.data?.threadId;
  return typeof threadId === "string" && threadId.trim() ? threadId : undefined;
}

export function pushNotificationPlatform(): "android" | "ios" {
  if (Platform.OS === "android" || Platform.OS === "ios") {
    return Platform.OS;
  }
  throw new Error("Push notifications are available only in the iOS and Android apps.");
}
