#if canImport(UIKit)
import CBakeNativeRust
import UIKit

/// Native iOS `UICollectionView`-backed virtualized List for BakeNative:
/// - Adopts baked cold-start slots `0..<poolSize` with `viewsCreatedOnAdopt = 0`.
/// - Dispatches isolated per-slot `onBind(slotIndex, rowPos)` / `onUnbind(slotIndex)`.
/// - Zero Objective-C annotations (inherits `UICollectionView` which already conforms to `NSObjectProtocol`).
@MainActor
public final class BakeCollectionList: UICollectionView, UICollectionViewDataSource, UICollectionViewDelegateFlowLayout, BakeFramedView {
  private static let cellReuseId = "bn-slot-cell"

  private final class SlotCell: UICollectionViewCell {
    var slotIndex: Int = -1
    var boundRow: Int = -1

    override func layoutSubviews() {
      super.layoutSubviews()
      if let child = contentView.subviews.first, child.frame != contentView.bounds {
        child.frame = contentView.bounds
      }
    }
  }

  private let flowLayout: UICollectionViewFlowLayout
  private var configuredItemCount: Int = 0
  private var itemHeightPt: CGFloat = 64.0
  private var isHorizontal: Bool = false
  private var needsReload: Bool = false
  private var reportedOffset: CGPoint = .zero
  private var hasBorder = false

  private var slots: [UIView] = []
  private var freeSlots: [Int] = []
  private var cellSlotIndex: [ObjectIdentifier: Int] = [:]
  private var slotOwners: [Int: SlotCell] = [:]

  private var onBindSlot: (@MainActor (Int, Int) -> Void)?
  private var onUnbindSlot: (@MainActor (Int) -> Void)?
  /// The core places a slot in page coordinates (client rects, accessibility frames) at the row
  /// this recycler bound it to, less the list's scroll: the host reports both.
  var onSlotRow: (@MainActor (UIView, Int) -> Void)?
  var onScrollOffset: (@MainActor (UIView, CGPoint) -> Void)?
  private var panDismissAction: BakeNativeTargetAction?

  public init() {
    let layout = UICollectionViewFlowLayout()
    layout.minimumLineSpacing = 0
    layout.minimumInteritemSpacing = 0
    layout.scrollDirection = .vertical
    self.flowLayout = layout
    super.init(frame: .zero, collectionViewLayout: layout)
    backgroundColor = .clear
    clipsToBounds = true
    showsVerticalScrollIndicator = false
    showsHorizontalScrollIndicator = false
    contentInsetAdjustmentBehavior = .never
    keyboardDismissMode = .onDrag
    let dismissAction = BakeNativeTargetAction { [weak self] sender in
      guard let self, let pan = sender as? UIPanGestureRecognizer else { return }
      if pan.state == .began && self.keyboardDismissMode == .onDrag {
        self.window?.endEditing(true)
      }
    }
    panDismissAction = dismissAction
    panGestureRecognizer.addTarget(dismissAction, action: BakeNativeTargetAction.selector)
    isPrefetchingEnabled = false
    register(SlotCell.self, forCellWithReuseIdentifier: Self.cellReuseId)
    dataSource = self
    delegate = self
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { fatalError("init(coder:) unused") }

  public var registeredSlotCount: Int { slots.count }

  private func scheduleReload() {
    needsReload = true
    setNeedsLayout()
  }

  public override func layoutSubviews() {
    if needsReload && configuredItemCount > 0 && !slots.isEmpty && bounds.width > 0 && bounds.height > 0 {
      needsReload = false
      reloadData()
    }
    super.layoutSubviews()
    // Only bordered lists can have a padding-box background or a border ring.
    if hasBorder { bakePlaceBoxDecorations(of: self) }
    // A scroll lays the list out again (UIScrollView moves its bounds).
    if contentOffset != reportedOffset {
      reportedOffset = contentOffset
      onScrollOffset?(self, contentOffset)
    }
  }

  func setListConfig(itemCount: Int, itemHeight: CGFloat, horizontal: Bool = false) {
    let nextH = max(1, itemHeight)
    let changed = configuredItemCount != itemCount || itemHeightPt != nextH || isHorizontal != horizontal
    configuredItemCount = itemCount
    itemHeightPt = nextH
    if isHorizontal != horizontal {
      isHorizontal = horizontal
      flowLayout.scrollDirection = horizontal ? .horizontal : .vertical
    }
    if changed {
      flowLayout.invalidateLayout()
      if !slots.isEmpty {
        scheduleReload()
      }
    }
  }

  func setBindHandlers(
    onBind: (@MainActor (Int, Int) -> Void)?,
    onUnbind: (@MainActor (Int) -> Void)?
  ) {
    onBindSlot = onBind
    onUnbindSlot = onUnbind
  }

  func registerSlot(_ slotView: UIView, at index: Int) {
    if slots.contains(where: { $0 === slotView }) { return }
    let idx: Int
    if index >= 0 && index <= slots.count {
      slots.insert(slotView, at: index)
      idx = index
    } else {
      idx = slots.count
      slots.append(slotView)
    }
    freeSlots.append(idx)
    if configuredItemCount > 0 {
      scheduleReload()
    }
  }

  func unregisterSlot(_ slotView: UIView) {
    slotView.removeFromSuperview()
    if let i = slots.firstIndex(where: { $0 === slotView }) {
      slots.remove(at: i)
      freeSlots.removeAll { $0 == i }
    }
  }

  func applyFrame(_ rect: CGRect) {
    let sizeChanged = frame.size != rect.size
    if frame != rect {
      frame = rect
    }
    if sizeChanged {
      flowLayout.invalidateLayout()
      if configuredItemCount > 0 && !slots.isEmpty {
        scheduleReload()
      }
    }
  }

  func applyVisual(_ visual: bake_applied_visual) {
    hasBorder = visual.border_width > 0
    applyCommonVisual(self, visual)
    clipsToBounds = true
  }

  // MARK: - UICollectionViewDataSource

  public func collectionView(_ collectionView: UICollectionView, numberOfItemsInSection section: Int) -> Int {
    slots.isEmpty ? 0 : configuredItemCount
  }

  public func collectionView(_ collectionView: UICollectionView, cellForItemAt indexPath: IndexPath) -> UICollectionViewCell {
    guard let cell = dequeueReusableCell(withReuseIdentifier: Self.cellReuseId, for: indexPath) as? SlotCell else {
      return UICollectionViewCell()
    }
    let cid = ObjectIdentifier(cell)
    var slotIdx = cellSlotIndex[cid] ?? -1
    if slotIdx < 0 {
      if !freeSlots.isEmpty {
        slotIdx = freeSlots.removeFirst()
      } else {
        // Reclaim a slot from an offscreen (non-visible) cell so fast scrolling never displays a blank cell.
        let visibleIds = Set(visibleCells.map { ObjectIdentifier($0) })
        if let (reclaimIdx, oldCell) = slotOwners.first(where: { !visibleIds.contains(ObjectIdentifier($0.value)) }) {
          cellSlotIndex.removeValue(forKey: ObjectIdentifier(oldCell))
          oldCell.slotIndex = -1
          oldCell.boundRow = -1
          slotOwners.removeValue(forKey: reclaimIdx)
          slotIdx = reclaimIdx
        } else {
          slotIdx = -1
        }
      }
      if slotIdx >= 0 && slotIdx < slots.count {
        cellSlotIndex[cid] = slotIdx
        slotOwners[slotIdx] = cell
        cell.slotIndex = slotIdx
        let slotView = slots[slotIdx]
        slotView.removeFromSuperview()
        slotView.frame = cell.contentView.bounds
        slotView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        cell.contentView.addSubview(slotView)
      }
    }
    if slotIdx >= 0 {
      let slotView = slots[slotIdx]
      if slotView.frame != cell.contentView.bounds {
        slotView.frame = cell.contentView.bounds
      }
      if cell.boundRow != indexPath.item {
        cell.boundRow = indexPath.item
        onSlotRow?(slotView, indexPath.item)
        onBindSlot?(slotIdx, indexPath.item)
      }
    }
    return cell
  }

  public func collectionView(
    _ collectionView: UICollectionView,
    didEndDisplaying cell: UICollectionViewCell,
    forItemAt indexPath: IndexPath
  ) {
    if let sc = cell as? SlotCell, sc.slotIndex >= 0 {
      onUnbindSlot?(sc.slotIndex)
    }
  }

  // MARK: - UICollectionViewDelegateFlowLayout

  public func collectionView(
    _ collectionView: UICollectionView,
    layout collectionViewLayout: UICollectionViewLayout,
    sizeForItemAt indexPath: IndexPath
  ) -> CGSize {
    if isHorizontal {
      return CGSize(width: itemHeightPt, height: max(1, bounds.height))
    } else {
      return CGSize(width: max(1, bounds.width), height: itemHeightPt)
    }
  }
}
#endif
