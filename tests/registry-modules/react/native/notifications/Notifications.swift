// Notifications on iOS and macOS: UserNotifications (UNUserNotificationCenter) async APIs.
// Spec: Notifications.native.ts next to this file; bake build generates NotificationsSpec.
// Copied into the app by `bake add notifications` (registry/modules/notifications); the app owns it.
//
// Host AppDelegate hooks can forward remote push tokens and notification callbacks via
// `NotificationsModule.setPushToken(_:)`, `NotificationsModule.dispatchReceive(_:)`, and
// `NotificationsModule.dispatchResponse(_:)`.
#if canImport(BakeNativeApple)
import BakeNativeApple
#elseif canImport(BakeNativeKit)
import BakeNativeKit
#elseif canImport(BakeNativeAppKit)
import BakeNativeAppKit
#endif
import Foundation
import UserNotifications
#if canImport(UIKit)
import UIKit
#elseif canImport(AppKit)
import AppKit
#endif

/// `native.Notifications`: local scheduling, badge counts, push token, and notification events.
public final class NotificationsModule: NotificationsSpec {
  private final class Hub: @unchecked Sendable {
    let lock = NSLock()
    var pushToken: String?
    var pendingResponse: NotificationPayload?
    var tokenListeners: [UUID: @Sendable (String) -> Void] = [:]
    var badgeCount: Int = 0
    var receiveListeners: [UUID: @Sendable (NotificationPayload) -> Void] = [:]
    var responseListeners: [UUID: @Sendable (NotificationPayload) -> Void] = [:]
  }

  private static let hub = Hub()

  public init() {}

  /// Records the APNs device token string supplied by the host application.
  public static func setPushToken(_ token: String?) {
    hub.lock.lock()
    let previous = hub.pushToken
    hub.pushToken = token
    let listeners = Array(hub.tokenListeners.values)
    hub.lock.unlock()
    if let token, previous != nil, previous != token {
      for emit in listeners { emit(token) }
    }
  }

  /// Forwards a foreground notification payload to active JS `onReceive` subscribers.
  public static func dispatchReceive(_ payload: NotificationPayload) {
    hub.lock.lock()
    let listeners = Array(hub.receiveListeners.values)
    hub.lock.unlock()
    for emit in listeners { emit(payload) }
  }

  /// Forwards a notification tap/action payload to active JS `onResponse` subscribers.
  public static func dispatchResponse(_ payload: NotificationPayload) {
    hub.lock.lock()
    let listeners = Array(hub.responseListeners.values)
    if listeners.isEmpty { hub.pendingResponse = payload }
    hub.lock.unlock()
    for emit in listeners { emit(payload) }
  }

  public func scheduleLocal(request: LocalNotificationRequest) async throws -> String {
    let title = request.title.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !title.isEmpty else {
      throw BakeNativeModuleError(code: "E_ARGUMENT", "Notifications.scheduleLocal: title must not be empty")
    }
    if let delay = request.delaySeconds {
      guard delay.isFinite && delay >= 0 else {
        throw BakeNativeModuleError(
          code: "E_ARGUMENT",
          "Notifications.scheduleLocal: delaySeconds must be finite and >= 0"
        )
      }
    }
    if let badge = request.badge, badge < 0 {
      throw BakeNativeModuleError(code: "E_ARGUMENT", "Notifications.scheduleLocal: badge must be >= 0")
    }

    let id = (request.id?.isEmpty == false) ? request.id! : UUID().uuidString
    let content = UNMutableNotificationContent()
    content.title = title
    if let body = request.body {
      content.body = body
    }
    if let badge = request.badge {
      content.badge = NSNumber(value: badge)
    }
    if let data = request.data {
      content.userInfo = data
    }
    content.sound = .default

    let trigger: UNNotificationTrigger?
    if let delay = request.delaySeconds, delay > 0 {
      trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1.0, delay), repeats: false)
    } else {
      trigger = nil
    }

    let unRequest = UNNotificationRequest(identifier: id, content: content, trigger: trigger)
    do {
      try await UNUserNotificationCenter.current().add(unRequest)
    } catch {
      throw BakeNativeModuleError(code: "E_FAILED", "Notifications.scheduleLocal failed: \(error.localizedDescription)")
    }
    return id
  }

  public func cancel(id: String) async throws {
    let center = UNUserNotificationCenter.current()
    center.removePendingNotificationRequests(withIdentifiers: [id])
    center.removeDeliveredNotifications(withIdentifiers: [id])
  }

  public func cancelAll() async throws {
    let center = UNUserNotificationCenter.current()
    center.removeAllPendingNotificationRequests()
    center.removeAllDeliveredNotifications()
  }

  @MainActor public func getBadgeCount() async throws -> Int {
    #if canImport(UIKit)
    return UIApplication.shared.applicationIconBadgeNumber
    #elseif canImport(AppKit)
    if let label = NSApplication.shared.dockTile.badgeLabel, let n = Int(label) {
      return n
    }
    Self.hub.lock.lock()
    let count = Self.hub.badgeCount
    Self.hub.lock.unlock()
    return count
    #else
    Self.hub.lock.lock()
    let count = Self.hub.badgeCount
    Self.hub.lock.unlock()
    return count
    #endif
  }

  @MainActor public func setBadgeCount(count: Int) async throws {
    guard count >= 0 else {
      throw BakeNativeModuleError(code: "E_ARGUMENT", "Notifications.setBadgeCount: count must be >= 0")
    }
    Self.hub.lock.lock()
    Self.hub.badgeCount = count
    Self.hub.lock.unlock()

    if #available(iOS 16.0, macOS 13.0, *) {
      do {
        try await UNUserNotificationCenter.current().setBadgeCount(count)
        return
      } catch {
        // Fall through to platform badge setter if authorization has not been granted yet.
      }
    }
    #if canImport(UIKit)
    UIApplication.shared.applicationIconBadgeNumber = count
    #elseif canImport(AppKit)
    NSApplication.shared.dockTile.badgeLabel = count > 0 ? "\(count)" : nil
    #endif
  }

  public func getPushToken() async throws -> String? {
    Self.hub.lock.lock()
    let token = Self.hub.pushToken
    Self.hub.lock.unlock()
    return token
  }

  public func getDevicePushToken() async throws -> DevicePushToken? {
    #if os(iOS)
    return try await APNsRegistration.device()
    #else
    return nil
    #endif
  }

  public func onTokenChange(emit: @escaping @Sendable (String) -> Void) throws -> BakeNativeSubscription {
    let key = UUID()
    Self.hub.lock.withLock { Self.hub.tokenListeners[key] = emit }
    return BakeNativeSubscription {
      Self.hub.lock.withLock { Self.hub.tokenListeners[key] = nil }
    }
  }

  public func getInitialResponse() async throws -> NotificationPayload? {
    Self.hub.lock.withLock {
      defer { Self.hub.pendingResponse = nil }
      return Self.hub.pendingResponse
    }
  }

  public func onReceive(emit: @escaping @Sendable (NotificationPayload) -> Void) throws -> BakeNativeSubscription {
    let token = UUID()
    Self.hub.lock.lock()
    Self.hub.receiveListeners[token] = emit
    Self.hub.lock.unlock()
    return BakeNativeSubscription {
      Self.hub.lock.lock()
      Self.hub.receiveListeners.removeValue(forKey: token)
      Self.hub.lock.unlock()
    }
  }

  public func onResponse(emit: @escaping @Sendable (NotificationPayload) -> Void) throws -> BakeNativeSubscription {
    let token = UUID()
    Self.hub.lock.lock()
    Self.hub.responseListeners[token] = emit
    Self.hub.lock.unlock()
    return BakeNativeSubscription {
      Self.hub.lock.lock()
      Self.hub.responseListeners.removeValue(forKey: token)
      Self.hub.lock.unlock()
    }
  }
}
