import SwiftUI
import UIKit

/// The Starter app's first screen (examples/app: app bar with a 5-way switcher, counter button,
/// logo, title, lede, four documentation cards) written natively, once in UIKit and once in
/// SwiftUI: the baselines of the embedding cost table (docs: guides/embedding-cost). The logo is
/// an SF Symbol (a native app ships its logo as an asset, not as SVG path data).
/// Nothing here depends on BakeNative: the size shells (Shell/) compile this file without BakeNativeKit.
enum StarterContent {
  static let demos = ["Starter", "Transit", "Todo", "Stats", "Controls"]
  static let links: [(title: String, body: String)] = [
    ("Quick start", "Scaffold an app, mount a component, and the .tsrx essentials."),
    ("Core APIs", "State, events, context, effects, async UI, and server rendering."),
    ("TSRX vs TSX", "What the .tsrx dialect adds on top of ordinary JSX."),
    ("Differences from React", "The deliberate divergences. Everything else matching is the point."),
  ]
  static let lede = "React’s programming model, compiled. Edit src/App.tsrx and save — the page updates without a reload."

  /// The screen's font: the system font unless the app sets another (the brownfield app sets
  /// Geist, the font its Octane examples draw in; the size shells keep the system font).
  @MainActor static var font: (CGFloat, UIFont.Weight) -> UIFont = { .systemFont(ofSize: $0, weight: $1) }

  // The example's palette (styles.css), light and dark.
  static let bg = UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: 0x23272f) : .white }
  static let text = UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: 0xf4eee8) : UIColor(hex: 0x1c2027) }
  static let secondary = UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: 0x99a1b3) : UIColor(hex: 0x5c6473) }
  static let accent = UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: 0xff415a) : UIColor(hex: 0xe8304a) }
  static let border = UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 1, alpha: 0.1) : UIColor(white: 0, alpha: 0.12) }
  static let surface = UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 1, alpha: 0.03) : UIColor(white: 0, alpha: 0.025) }
}

extension UIColor {
  convenience init(hex: UInt32) {
    self.init(red: CGFloat(hex >> 16 & 0xff) / 255, green: CGFloat(hex >> 8 & 0xff) / 255, blue: CGFloat(hex & 0xff) / 255, alpha: 1)
  }
}

/// Lifecycle hooks for the open latency trace (the app sets them to OpenTrace; no-ops otherwise).
enum StarterHooks {
  @MainActor static var mark: (String) -> Void = { _ in }
  @MainActor static var didAppear: () -> Void = {}
}

// MARK: UIKit

final class StarterUIKitViewController: UIViewController {
  private var count = 0
  private let counter = UIButton(configuration: .gray())
  private var cardViews: [UIView] = []

  override func loadView() { StarterHooks.mark("loadView"); super.loadView() }
  override func viewWillAppear(_ animated: Bool) { StarterHooks.mark("viewWillAppear"); super.viewWillAppear(animated) }
  override func viewIsAppearing(_ animated: Bool) { StarterHooks.mark("viewIsAppearing"); super.viewIsAppearing(animated) }
  override func viewWillLayoutSubviews() { StarterHooks.mark("viewWillLayoutSubviews"); super.viewWillLayoutSubviews() }
  override func viewDidLayoutSubviews() { super.viewDidLayoutSubviews(); StarterHooks.mark("viewDidLayoutSubviews") }
  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    StarterHooks.mark("viewDidAppear")
    StarterHooks.didAppear()
  }

  override func viewDidLoad() {
    StarterHooks.mark("viewDidLoad")
    super.viewDidLoad()
    view.backgroundColor = StarterContent.bg

    let scroll = UIScrollView()
    scroll.alwaysBounceVertical = true
    scroll.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(scroll)

    // App bar.
    let brand = label("BakeNative", StarterContent.font(20, .bold), StarterContent.text)
    let note = label("One .tsrx app on web, macOS and iOS", StarterContent.font(14, .regular), StarterContent.secondary)
    let brandRow = UIStackView(arrangedSubviews: [brand, note])
    brandRow.axis = .vertical
    brandRow.spacing = 2
    let segments = UISegmentedControl(items: StarterContent.demos)
    segments.selectedSegmentIndex = 0
    let appbar = UIStackView(arrangedSubviews: [brandRow, segments])
    appbar.axis = .vertical
    appbar.spacing = 16
    appbar.isLayoutMarginsRelativeArrangement = true
    appbar.directionalLayoutMargins = .init(top: 16, leading: 24, bottom: 16, trailing: 24)

    // Page.
    counter.configuration?.title = "Count: 0"
    counter.addAction(UIAction { [weak self] _ in self?.increment() }, for: .primaryActionTriggered)
    let mark = UIImageView(image: UIImage(systemName: "flame.fill"))
    mark.tintColor = StarterContent.accent
    mark.contentMode = .scaleAspectFit
    mark.widthAnchor.constraint(equalToConstant: 80).isActive = true
    mark.heightAnchor.constraint(equalToConstant: 100).isActive = true
    let title = label("octane", StarterContent.font(48, .bold), StarterContent.text)
    let lede = label(StarterContent.lede, StarterContent.font(20, .regular), StarterContent.secondary)
    lede.textAlignment = .center
    cardViews = StarterContent.links.map(card)
    let cards = UIStackView(arrangedSubviews: cardViews)
    cards.axis = .vertical
    cards.spacing = 12
    let page = UIStackView(arrangedSubviews: [counter, mark, title, lede, cards])
    page.axis = .vertical
    page.alignment = .center
    page.spacing = 20
    page.isLayoutMarginsRelativeArrangement = true
    page.directionalLayoutMargins = .init(top: 48, leading: 24, bottom: 48, trailing: 24)
    cards.widthAnchor.constraint(equalTo: page.layoutMarginsGuide.widthAnchor).isActive = true

    let column = UIStackView(arrangedSubviews: [appbar, page])
    column.axis = .vertical
    column.translatesAutoresizingMaskIntoConstraints = false
    scroll.addSubview(column)
    NSLayoutConstraint.activate([
      scroll.topAnchor.constraint(equalTo: view.topAnchor),
      scroll.bottomAnchor.constraint(equalTo: view.bottomAnchor),
      scroll.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      scroll.trailingAnchor.constraint(equalTo: view.trailingAnchor),
      column.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor),
      column.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor),
      column.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor),
      column.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor),
      column.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor),
    ])
  }

  private func increment() {
    count += 1
    counter.configuration?.title = "Count: \(count)"
  }

  private func label(_ s: String, _ font: UIFont, _ color: UIColor) -> UILabel {
    let l = UILabel()
    l.text = s
    l.font = font
    l.textColor = color
    l.numberOfLines = 0
    return l
  }

  private func card(_ link: (title: String, body: String)) -> UIView {
    let t = label(link.title, StarterContent.font(15, .semibold), StarterContent.text)
    let b = label(link.body, StarterContent.font(13, .regular), StarterContent.secondary)
    let s = UIStackView(arrangedSubviews: [t, b])
    s.axis = .vertical
    s.spacing = 2
    s.isLayoutMarginsRelativeArrangement = true
    s.directionalLayoutMargins = .init(top: 16, leading: 16, bottom: 16, trailing: 16)
    s.backgroundColor = StarterContent.surface
    s.layer.cornerRadius = 14
    s.layer.borderWidth = 1
    s.layer.borderColor = StarterContent.border.cgColor
    return s
  }

  override func traitCollectionDidChange(_ previous: UITraitCollection?) {
    super.traitCollectionDidChange(previous)
    for c in cardViews { c.layer.borderColor = StarterContent.border.cgColor }
  }
}

// MARK: SwiftUI

struct StarterSwiftUIView: View {
  @State private var count = 0
  @State private var demo = 0

  var body: some View {
    ScrollView {
      VStack(spacing: 0) {
        VStack(alignment: .leading, spacing: 16) {
          VStack(alignment: .leading, spacing: 2) {
            Text("BakeNative").font(Font(StarterContent.font(20, .bold))).foregroundStyle(Color(StarterContent.text))
            Text("One .tsrx app on web, macOS and iOS").font(Font(StarterContent.font(14, .regular))).foregroundStyle(Color(StarterContent.secondary))
          }
          Picker("Demos", selection: $demo) {
            ForEach(StarterContent.demos.indices, id: \.self) { Text(StarterContent.demos[$0]).tag($0) }
          }
          .pickerStyle(.segmented)
        }
        .padding(.horizontal, 24)
        .padding(.vertical, 16)
        .frame(maxWidth: .infinity, alignment: .leading)

        VStack(spacing: 20) {
          Button("Count: \(count)") { count += 1 }.buttonStyle(.bordered)
          Image(systemName: "flame.fill").resizable().scaledToFit().frame(width: 80, height: 100)
            .foregroundStyle(Color(StarterContent.accent))
          Text("octane").font(Font(StarterContent.font(48, .bold))).foregroundStyle(Color(StarterContent.text))
          Text(StarterContent.lede).font(Font(StarterContent.font(20, .regular))).multilineTextAlignment(.center)
            .foregroundStyle(Color(StarterContent.secondary))
          VStack(spacing: 12) {
            ForEach(StarterContent.links, id: \.title) { link in
              VStack(alignment: .leading, spacing: 2) {
                Text(link.title).font(Font(StarterContent.font(15, .semibold))).foregroundStyle(Color(StarterContent.text))
                Text(link.body).font(Font(StarterContent.font(13, .regular))).foregroundStyle(Color(StarterContent.secondary))
              }
              .padding(16)
              .frame(maxWidth: .infinity, alignment: .leading)
              .background(Color(StarterContent.surface), in: RoundedRectangle(cornerRadius: 14))
              .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color(StarterContent.border), lineWidth: 1))
            }
          }
        }
        .padding(.horizontal, 24)
        .padding(.vertical, 48)
      }
    }
    .background(Color(StarterContent.bg))
  }
}

/// The SwiftUI screen pushed as a view controller, with the same lifecycle marks.
final class StarterHostingController: UIHostingController<StarterSwiftUIView> {
  init() {
    StarterHooks.mark("hostingInit")
    super.init(rootView: StarterSwiftUIView())
  }
  @MainActor required dynamic init?(coder: NSCoder) { fatalError() }

  override func loadView() { StarterHooks.mark("loadView"); super.loadView() }
  override func viewDidLoad() { StarterHooks.mark("viewDidLoad"); super.viewDidLoad() }
  override func viewWillAppear(_ animated: Bool) { StarterHooks.mark("viewWillAppear"); super.viewWillAppear(animated) }
  override func viewIsAppearing(_ animated: Bool) { StarterHooks.mark("viewIsAppearing"); super.viewIsAppearing(animated) }
  override func viewWillLayoutSubviews() { StarterHooks.mark("viewWillLayoutSubviews"); super.viewWillLayoutSubviews() }
  override func viewDidLayoutSubviews() { super.viewDidLayoutSubviews(); StarterHooks.mark("viewDidLayoutSubviews") }
  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    StarterHooks.mark("viewDidAppear")
    StarterHooks.didAppear()
  }
}
