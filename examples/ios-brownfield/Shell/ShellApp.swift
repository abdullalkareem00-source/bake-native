#if BAKE_EMBED
import BakeNativeKit
#endif
import UIKit

// Size shells: one minimal UIKit app built twice (without and with BakeNativeKit / BakeNativeRootView).
@main
final class ShellAppDelegate: UIResponder, UIApplicationDelegate {
  func application(
    _ application: UIApplication,
    configurationForConnecting session: UISceneSession,
    options: UIScene.ConnectionOptions
  ) -> UISceneConfiguration {
    let c = UISceneConfiguration(name: nil, sessionRole: session.role)
    c.delegateClass = ShellSceneDelegate.self
    return c
  }
}

final class ShellSceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options: UIScene.ConnectionOptions
  ) {
    guard let scene = scene as? UIWindowScene else { return }
    let window = UIWindow(windowScene: scene)
    window.rootViewController = UINavigationController(rootViewController: ShellCatalog())
    window.makeKeyAndVisible()
    self.window = window
  }
}

#if BAKE_EMBED
@MainActor
private final class ShellDirectViewController: UIViewController {
  private let bundleDir: URL
  private let rootView = BakeNativeRootView()
  private var loaded = false

  init(bundleDir: URL) {
    self.bundleDir = bundleDir
    super.init(nibName: nil, bundle: nil)
    title = "Starter (BakeNative)"
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { fatalError("init(coder:) unused") }

  deinit {
    MainActor.assumeIsolated { rootView.destroy() }
  }

  override func loadView() {
    view = rootView
  }

  override func viewDidLayoutSubviews() {
    super.viewDidLayoutSubviews()
    guard !loaded, rootView.bounds.width > 0 else { return }
    loaded = true
    let baked = try? Data(contentsOf: bundleDir.appending(path: "frame.baked"))
    if let hbc = try? Data(contentsOf: bundleDir.appending(path: "app.hbc")) {
      rootView.loadBundle(baked: baked, bundle: hbc, initialSize: rootView.bounds.size)
    }
  }
}
#endif

@MainActor
final class ShellCatalog: UITableViewController {
  private var rows: [(String, () -> UIViewController)] {
    var r: [(String, () -> UIViewController)] = [
      ("Starter (UIKit)", { StarterUIKitViewController() }),
      ("Starter (SwiftUI)", { StarterHostingController() }),
    ]
    #if BAKE_EMBED
    if let dir = Bundle.main.url(forResource: "Bundles", withExtension: nil)?.appending(path: "starter")
      ?? Bundle.main.url(forResource: "OctaneBundle", withExtension: nil)?.appending(path: "app")
    {
      r.append(("Starter (BakeNative)", { ShellDirectViewController(bundleDir: dir) }))
    }
    #endif
    return r
  }

  override func viewDidLoad() {
    super.viewDidLoad()
    title = "Shell"
  }

  override func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int { rows.count }

  override func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
    let cell = UITableViewCell()
    var c = cell.defaultContentConfiguration()
    c.text = rows[indexPath.row].0
    cell.contentConfiguration = c
    return cell
  }

  override func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
    navigationController?.pushViewController(rows[indexPath.row].1(), animated: true)
  }
}
