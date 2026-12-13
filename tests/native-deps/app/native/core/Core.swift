import BakeNativeKit
import DequeModule

/// Calls into its Swift package dependency (swift-collections).
public final class CoreModule: CoreSpec {
  private var pings = Deque<Int>()

  public init() {}

  public func ping() throws {
    pings.append(pings.count)
  }
}
