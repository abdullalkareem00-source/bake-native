// Notifications: local notification scheduling, app icon badge counts, push token retrieval,
// and receive/response event streams.
//
//   import { Notifications } from '../native/notifications/Notifications.native';
//   const id = await Notifications.scheduleLocal({ title: 'Reminder', body: 'Stand up', delaySeconds: 5 });
//   const stop = Notifications.onResponse((n) => console.log('Tapped:', n.id));
//
// The spec for Notifications.swift (iOS and macOS: UserNotifications), Notifications.kt
// (Android: NotificationManager), notifications.rs (Windows) and Notifications.web.ts.
import { NativeModuleRegistry, type Int, type NativeModule, type Unsubscribe } from '@bake-native/core';

/** Parameters for scheduling a local notification. */
export interface LocalNotificationRequest {
  /** Optional caller-chosen identifier; a random UUID is generated when omitted. */
  id?: string;
  /** Notification title (must not be empty). */
  title: string;
  /** Optional notification body text. */
  body?: string;
  /** Delay before delivery in seconds (must be finite and >= 0; immediate when omitted or 0). */
  delaySeconds?: number;
  /** Optional non-negative app badge count to apply when delivered. */
  badge?: Int;
  /** Arbitrary string key-value payload attached to the notification. */
  data?: Record<string, string>;
}

/** Native credentials for one app installation. */
export interface DevicePushToken {
  transport: string;
  data: string;
  installationId: string;
  appId: string;
  development: boolean;
}

/** Payload delivered to `onReceive` and `onResponse` listeners. */
export interface NotificationPayload {
  /** Notification identifier. */
  id: string;
  /** Notification title, if present. */
  title?: string;
  /** Notification body, if present. */
  body?: string;
  /** Attached string metadata, if present. */
  data?: Record<string, string>;
}

/**
 * Local and push notifications, badge count management, and delivery/tap events.
 * On Windows, `scheduleLocal` delivers notifications in-process to `onReceive` listeners rather
 * than posting system toast notifications.
 * @throws E_ARGUMENT empty `title`, invalid/negative `delaySeconds`, or negative badge `count`
 * @throws E_PERMISSION notification permission has not been granted
 * @throws E_UNAVAILABLE notification services are unavailable on this host
 * @throws E_FAILED scheduling or updating notifications failed
 */
export interface Notifications extends NativeModule {
  /**
   * Schedules a local notification and resolves with its identifier.
   * On Windows, fires in-process to `onReceive` listeners after `delaySeconds`.
   * @permission notifications
   */
  scheduleLocal(request: LocalNotificationRequest): Promise<string>;
  /** Cancels a scheduled or delivered notification by identifier. */
  cancel(id: string): Promise<void>;
  /** Cancels all pending and delivered notifications for this app. */
  cancelAll(): Promise<void>;
  /** Returns the current app icon badge count. */
  getBadgeCount(): Promise<Int>;
  /** Sets the app icon badge count (must be >= 0; 0 clears the badge). */
  setBadgeCount(count: Int): Promise<void>;
  /**
   * Returns the current remote push notification token, or null if unavailable.
   * @permission notifications
   */
  getPushToken(): Promise<string | null>;
  /**
   * Registers the device with APNs or FCM. Returns null on unsupported hosts.
   * @permission notifications
   */
  getDevicePushToken(): Promise<DevicePushToken | null>;
  /** Emits the new native token when registration changes. */
  onTokenChange(listener: (token: string) => void): Unsubscribe;
  /** Consumes a tap received before the response listener was attached. */
  getInitialResponse(): Promise<NotificationPayload | null>;
  /** Emits when a notification arrives while the app is running. */
  onReceive(listener: (notification: NotificationPayload) => void): Unsubscribe;
  /** Emits when the user taps or interacts with a notification. */
  onResponse(listener: (notification: NotificationPayload) => void): Unsubscribe;
}

export const Notifications = /* @__PURE__ */ NativeModuleRegistry.getEnforcing<Notifications>('Notifications');

declare module '@bake-native/core' {
  interface NativeModules {
    Notifications: Notifications;
  }
}
