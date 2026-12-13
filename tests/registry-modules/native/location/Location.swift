// Location on iOS and macOS: CoreLocation pure-Swift AsyncSequence (`CLLocationUpdate.liveUpdates`)
// on iOS 17+ / macOS 14+ (zero NSObject delegates). Spec: Location.native.ts next to this file;
// bake build generates LocationSpec. Copied into the app by `bake add location`
// (registry/modules/location); the app owns it.
//
// Add `NSLocationWhenInUseUsageDescription` to Info.plist before requesting location fixes.
#if canImport(BakeNativeApple)
import BakeNativeApple
#elseif canImport(BakeNativeKit)
import BakeNativeKit
#elseif canImport(BakeNativeAppKit)
import BakeNativeAppKit
#endif
import CoreLocation
import Foundation

/// `native.Location`: current position and continuous updates via `CLLocationUpdate.liveUpdates`.
public final class LocationModule: LocationSpec, @unchecked Sendable {
  private let lock = NSLock()
  private var watchOptions: LocationOptions?

  public init() {}

  public func getCurrentPosition(options: LocationOptions?) async throws -> LocationCoords {
    try Self.validateOptions(options, method: "getCurrentPosition")
    guard #available(iOS 17.0, macOS 14.0, *) else {
      throw BakeNativeModuleError(
        code: "E_UNAVAILABLE",
        "Location requires iOS 17+ or macOS 14+ for CLLocationUpdate.liveUpdates"
      )
    }
    let config = Self.configuration(for: options?.accuracy)
    do {
      for try await update in CLLocationUpdate.liveUpdates(config) {
        if #available(iOS 18, macOS 15, *),
           update.authorizationDenied || update.authorizationDeniedGlobally || update.authorizationRestricted {
          throw BakeNativeModuleError(code: "E_PERMISSION", "Location permission denied or restricted")
        }
        if let loc = update.location {
          return Self.coords(from: loc)
        }
      }
    } catch let error as BakeNativeModuleError {
      throw error
    } catch {
      throw BakeNativeModuleError(code: "E_FAILED", "Location.getCurrentPosition failed: \(error.localizedDescription)")
    }
    throw BakeNativeModuleError(code: "E_FAILED", "Location stream ended without producing a fix")
  }

  public func configureWatch(options: LocationOptions) async throws {
    try Self.validateOptions(options, method: "configureWatch")
    lock.lock()
    watchOptions = options
    lock.unlock()
  }

  public func onLocation(emit: @escaping @Sendable (LocationCoords) -> Void) throws -> BakeNativeSubscription {
    guard #available(iOS 17.0, macOS 14.0, *) else {
      throw BakeNativeModuleError(
        code: "E_UNAVAILABLE",
        "Location requires iOS 17+ or macOS 14+ for CLLocationUpdate.liveUpdates"
      )
    }
    lock.lock()
    let options = watchOptions
    lock.unlock()
    let config = Self.configuration(for: options?.accuracy)
    let minDistance = options?.distanceInterval ?? 0
    let minTimeMs = Double(options?.timeIntervalMs ?? 0)

    let task = Task.detached(priority: .utility) {
      var lastLocation: CLLocation?
      var lastEmitMs: Double = 0
      do {
        for try await update in CLLocationUpdate.liveUpdates(config) {
          if Task.isCancelled { break }
          guard let loc = update.location else { continue }
          let nowMs = loc.timestamp.timeIntervalSince1970 * 1000.0
          if minTimeMs > 0, (nowMs - lastEmitMs) < minTimeMs { continue }
          if minDistance > 0, let prev = lastLocation, loc.distance(from: prev) < minDistance { continue }
          lastLocation = loc
          lastEmitMs = nowMs
          emit(Self.coords(from: loc))
        }
      } catch {
        // Stream terminated or cancelled.
      }
    }

    return BakeNativeSubscription {
      task.cancel()
    }
  }

  @available(iOS 17.0, macOS 14.0, *)
  private static func configuration(for accuracy: LocationAccuracy?) -> CLLocationUpdate.LiveConfiguration {
    switch accuracy {
    case .best, .high:
      return .otherNavigation
    case .balanced, .low, .lowest, .none:
      return .default
    }
  }

  private static func validateOptions(_ options: LocationOptions?, method: String) throws {
    if let dist = options?.distanceInterval {
      guard dist.isFinite && dist >= 0 else {
        throw BakeNativeModuleError(
          code: "E_ARGUMENT",
          "Location.\(method): distanceInterval must be finite and >= 0"
        )
      }
    }
    if let timeMs = options?.timeIntervalMs, timeMs < 0 {
      throw BakeNativeModuleError(
        code: "E_ARGUMENT",
        "Location.\(method): timeIntervalMs must be >= 0"
      )
    }
  }

  private static func coords(from location: CLLocation) -> LocationCoords {
    LocationCoords(
      latitude: location.coordinate.latitude,
      longitude: location.coordinate.longitude,
      altitude: location.verticalAccuracy >= 0 ? location.altitude : nil,
      accuracy: location.horizontalAccuracy >= 0 ? location.horizontalAccuracy : nil,
      heading: location.course >= 0 ? location.course : nil,
      speed: location.speed >= 0 ? location.speed : nil,
      timestamp: location.timestamp.timeIntervalSince1970 * 1000.0
    )
  }
}
