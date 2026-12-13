import BakeNativeKit
import UIKit

@MainActor
public final class Bake__NAME__: UILabel, BakeNativeCustomView {
  public var onCustomEvent: (@MainActor (String, String?) -> Void)?

  public func applyCustomPayload(_ payload: String) {
    let props = try? JSONSerialization.jsonObject(with: Data(payload.utf8)) as? [String: Any]
    text = props?["text"] as? String
  }
}
