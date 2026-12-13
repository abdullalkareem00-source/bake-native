import Foundation
import UIKit
import UserNotifications

/// Forward the app delegate's two remote registration callbacks here.
@MainActor
public enum APNsRegistration {
  private static var pending: [CheckedContinuation<String, Error>] = []
  private static var timeout: Task<Void, Never>?

  public static func registered(_ data: Data) {
    let token = data.map { String(format: "%02x", $0) }.joined()
    NotificationsModule.setPushToken(token)
    finish(.success(token))
  }

  public static func failed(_ error: Error) {
    finish(.failure(error))
  }

  private static func finish(_ result: Result<String, Error>) {
    timeout?.cancel()
    timeout = nil
    let requests = pending
    pending.removeAll()
    for request in requests { request.resume(with: result) }
  }

  static func device() async throws -> DevicePushToken? {
    guard let appId = Bundle.main.bundleIdentifier else { return nil }
    let token = try await withCheckedThrowingContinuation { continuation in
      pending.append(continuation)
      guard pending.count == 1 else { return }
      timeout = Task {
        do { try await Task.sleep(for: .seconds(30)) } catch { return }
        failed(URLError(.timedOut))
      }
      UIApplication.shared.registerForRemoteNotifications()
    }
    let key = "bakenative.push.installation"
    let installation = UserDefaults.standard.string(forKey: key) ?? UUID().uuidString
    UserDefaults.standard.set(installation, forKey: key)
    return DevicePushToken(transport: "apns", data: token, installationId: installation,
                           appId: appId, development: development)
  }

  private static var development: Bool {
    #if targetEnvironment(simulator)
    return true
    #else
    guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
          let data = try? Data(contentsOf: url),
          let start = data.range(of: Data("<plist".utf8)),
          let end = data.range(of: Data("</plist>".utf8), in: start.lowerBound..<data.endIndex),
          let profile = try? PropertyListSerialization.propertyList(
            from: data[start.lowerBound..<end.upperBound], format: nil
          ) as? [String: Any],
          let entitlements = profile["Entitlements"] as? [String: Any] else { return false }
    return entitlements["aps-environment"] as? String == "development"
    #endif
  }
}

extension NotificationsModule {
  public static func payload(_ notification: UNNotification) -> NotificationPayload {
    let content = notification.request.content
    let info = content.userInfo
    let fields = info["body"] as? [String: Any] ?? info as? [String: Any] ?? [:]
    return NotificationPayload(id: notification.request.identifier, title: content.title, body: content.body,
                               data: fields.compactMapValues { $0 as? String })
  }
}
