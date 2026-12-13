#if canImport(UIKit)
import UIKit

/// One registration creates a fresh UIKit view and event emitter for every mount.
@MainActor
public protocol NativeView: AnyObject {
  associatedtype Content: UIView
  @ViewDefinition<Content> func definition() -> ViewDefinition<Content>
}

@MainActor
public final class ViewEventEmitter {
  fileprivate var send: (@MainActor (String, String?) -> Void)?

  public func callAsFunction<Payload: Encodable>(_ event: String, _ payload: Payload) {
    guard let send, let data = try? JSONEncoder().encode(payload) else { return }
    send(event, String(decoding: data, as: UTF8.self))
  }
}

@resultBuilder
public struct ViewDefinition<Content: UIView> {
  public struct Property {
    fileprivate let name: String
    fileprivate let apply: @MainActor (Content, Any) -> Void
  }

  fileprivate let name: String
  fileprivate let make: @MainActor (ViewEventEmitter) -> Content
  fileprivate let properties: [Property]

  public static func buildBlock(
    _ name: String, _ make: @escaping @MainActor (ViewEventEmitter) -> Content, _ properties: Property...
  ) -> ViewDefinition {
    precondition(!name.allSatisfy(\.isWhitespace), "A native view needs a name")
    var names = Set<String>()
    for property in properties {
      precondition(!property.name.allSatisfy(\.isWhitespace), "A property in \(name) needs a name")
      precondition(names.insert(property.name).inserted, "Duplicate property in \(name): \(property.name)")
    }
    return ViewDefinition(name: name, make: make, properties: properties)
  }
}

extension NativeView {
  public func Name(_ name: String) -> String { name }

  public func View(_ make: @escaping @MainActor () -> Content) -> @MainActor (ViewEventEmitter) -> Content {
    { _ in make() }
  }

  public func View(_ make: @escaping @MainActor (ViewEventEmitter) -> Content) -> @MainActor (ViewEventEmitter) -> Content {
    make
  }

  /// An omitted or null prop resets an optional value. Invalid values leave the property unchanged.
  public func Prop<Value: BakeNativeValueConvertible>(
    _ name: String, _ set: @escaping @MainActor (Content, Value) -> Void
  ) -> ViewDefinition<Content>.Property {
    .init(name: name) { view, raw in
      if let value = try? Value.fromJS(raw) { set(view, value) }
    }
  }
}

extension BakeNativeCustomViewRegistry {
  public func register<V: NativeView>(_ view: V) {
    let definition = view.definition()
    register(name: definition.name) { DefinedView(definition) }
  }
}

private final class DefinedView<Content: UIView>: UIView, BakeNativeCustomView {
  private let content: Content
  private let properties: [ViewDefinition<Content>.Property]
  private let emitter = ViewEventEmitter()
  var onCustomEvent: (@MainActor (String, String?) -> Void)? {
    get { emitter.send }
    set { emitter.send = newValue }
  }

  init(_ definition: ViewDefinition<Content>) {
    content = definition.make(emitter)
    properties = definition.properties
    super.init(frame: .zero)
    content.frame = bounds
    content.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    addSubview(content)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { fatalError() }

  func applyCustomPayload(_ payload: String) {
    guard let props = try? JSONSerialization.jsonObject(with: Data(payload.utf8)) as? [String: Any] else { return }
    for property in properties {
      property.apply(content, props[property.name] ?? NSNull())
    }
  }
}
#endif
