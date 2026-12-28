import ExpoModulesCore
import UIKit

final class T3AttachmentMenuView: ExpoView {
  let onSelect = EventDispatcher()
  let onQuickPhotos = EventDispatcher()
  private let button = UIButton(type: .custom)
  private let trigger = UIView()

  var items: [[String: String]] = [] {
    didSet {
      guard items != oldValue else { return }
      button.menu = UIMenu(children: items.compactMap { item in
        guard let id = item["id"], let title = item["title"] else { return nil }
        let image = item["image"].flatMap { UIImage(systemName: $0) }
        return UIAction(title: title, image: image) { [weak self] _ in
          self?.onSelect(["id": id])
        }
      })
    }
  }

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    button.showsMenuAsPrimaryAction = true
    button.isAccessibilityElement = false
    addSubview(button)
    // A primary-menu UIButton also presents on hold. Resolve the gestures before invoking it.
    addSubview(trigger)
    let hold = UILongPressGestureRecognizer(target: self, action: #selector(quickPhotos))
    let tap = UITapGestureRecognizer(target: self, action: #selector(showMenu))
    tap.require(toFail: hold)
    trigger.addGestureRecognizer(hold)
    trigger.addGestureRecognizer(tap)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    button.frame = bounds
    trigger.frame = bounds
  }

  override func accessibilityActivate() -> Bool {
    showMenu()
    return true
  }

  @objc private func showMenu() {
    button.performPrimaryAction()
  }

  @objc private func quickPhotos(_ sender: UILongPressGestureRecognizer) {
    guard sender.state == .began else { return }
    UIImpactFeedbackGenerator(style: .light).impactOccurred()
    onQuickPhotos([:])
  }
}
