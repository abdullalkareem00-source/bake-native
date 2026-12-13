import BrownfieldModules
import UIKit
import UserNotifications

extension AppDelegate: UNUserNotificationCenterDelegate {
  func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken token: Data) {
    APNsRegistration.registered(token)
  }

  func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
    APNsRegistration.failed(error)
  }

  nonisolated func userNotificationCenter(
    _ center: UNUserNotificationCenter, willPresent notification: UNNotification,
    withCompletionHandler complete: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    NotificationsModule.dispatchReceive(NotificationsModule.payload(notification))
    complete([.banner, .list, .sound])
  }

  nonisolated func userNotificationCenter(
    _ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
    withCompletionHandler complete: @escaping () -> Void
  ) {
    let payload = NotificationsModule.payload(response.notification)
    Task { @MainActor in RelayPush.open(payload) }
    complete()
  }
}

@MainActor
enum RelayPush {
  static weak var navigation: UINavigationController?
  private static var opened: String?

  static func open(_ response: UNNotificationResponse) {
    open(NotificationsModule.payload(response.notification))
  }

  static func open(_ payload: NotificationPayload) {
    guard let navigation, payload.id != opened, payload.data?["threadId"] != nil else { return }
    opened = payload.id
    if let relay = navigation.viewControllers.first(where: { ($0 as? ScreenViewController)?.receivesPush == true }) {
      navigation.popToViewController(relay, animated: false)
    } else if let entry = CatalogModel.pushEntry {
      navigation.pushViewController(ScreenViewController(entry: entry), animated: false)
    }
    NotificationsModule.dispatchResponse(payload)
  }
}
