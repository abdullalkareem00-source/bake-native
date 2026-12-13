import UIKit

/// Native preset launcher for any multi-screen catalog row (`screenPresets` in `examples.json`).
/// Launches each screen + structured `params` preset directly on frame 0 — with or without Hermes
/// (`holdHydration`).
@MainActor
final class ScreenLauncherViewController: UITableViewController {
  private let entry: CatalogModel.Entry
  private let presets: [CatalogModel.ScreenPreset]
  private var forceHoldJs = false

  init(entry: CatalogModel.Entry, presets: [CatalogModel.ScreenPreset]) {
    self.entry = entry
    self.presets = presets
    super.init(style: .insetGrouped)
    title = entry.title
    navigationItem.largeTitleDisplayMode = .never
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { fatalError("init(coder:) unused") }

  override func numberOfSections(in tableView: UITableView) -> Int { 2 }

  override func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int {
    section == 0 ? 1 : presets.count
  }

  override func tableView(_ tableView: UITableView, titleForHeaderInSection section: Int) -> String? {
    section == 0 ? "Hydration" : "Launch Presets"
  }

  override func tableView(_ tableView: UITableView, titleForFooterInSection section: Int) -> String? {
    section == 0
      ? "When enabled, Hermes never starts so only the baked frame-0 snapshot renders."
      : "Each preset launches the same single app.hbc with a different screen or structured frame-0 params."
  }

  override func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
    let cell = UITableViewCell(style: .subtitle, reuseIdentifier: nil)
    var c = cell.defaultContentConfiguration()
    if indexPath.section == 0 {
      c.text = "Force Frame-0 only (No JS)"
      c.secondaryText = "Hold Hermes hydration for every preset below"
      c.textProperties.font = AppFont.font(16, .medium, scaledAs: .body)
      c.secondaryTextProperties.font = AppFont.font(13, .regular, scaledAs: .subheadline)
      c.secondaryTextProperties.color = .secondaryLabel
      cell.contentConfiguration = c
      cell.selectionStyle = .none
      let toggle = UISwitch()
      toggle.isOn = forceHoldJs
      toggle.addAction(UIAction { [weak self] action in
        guard let self, let sw = action.sender as? UISwitch else { return }
        self.forceHoldJs = sw.isOn
        self.tableView.reloadSections(IndexSet(integer: 1), with: .none)
      }, for: .valueChanged)
      cell.accessoryView = toggle
      return cell
    }

    let preset = presets[indexPath.row]
    let noJs = forceHoldJs || preset.holdHydration == true
    c.text = preset.title
    c.secondaryText = preset.subtitle
    c.textProperties.font = AppFont.font(16, .medium, scaledAs: .body)
    c.secondaryTextProperties.font = AppFont.font(13, .regular, scaledAs: .subheadline)
    c.secondaryTextProperties.color = .secondaryLabel
    cell.contentConfiguration = c
    cell.accessoryType = .disclosureIndicator

    let badge = UILabel()
    badge.text = noJs ? " No JS " : " Adopt "
    badge.font = AppFont.font(11, .semibold, scaledAs: .caption2)
    badge.textColor = noJs ? .systemOrange : .systemIndigo
    badge.backgroundColor = (noJs ? UIColor.systemOrange : UIColor.systemIndigo).withAlphaComponent(0.14)
    badge.layer.cornerRadius = 6
    badge.clipsToBounds = true
    badge.sizeToFit()
    badge.frame = CGRect(x: 0, y: 0, width: badge.bounds.width + 8, height: badge.bounds.height + 4)
    cell.accessoryView = badge
    return cell
  }

  override func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
    tableView.deselectRow(at: indexPath, animated: true)
    guard indexPath.section == 1, indexPath.row < presets.count else { return }
    let preset = presets[indexPath.row]
    let noJs = forceHoldJs || preset.holdHydration == true
    let vc = ScreenViewController(
      entry: entry,
      screenOverride: preset.screen.isEmpty ? nil : preset.screen,
      paramsOverride: preset.params,
      holdHydrationOverride: noJs
    )
    navigationController?.pushViewController(vc, animated: true)
  }
}
