import HotwireNative
import UIKit

/// The native half of the "button" bridge component (src/controllers/bridge/button_controller.ts): a button in the
/// top bar with the page's title for it, which taps the page's link.
final class ButtonComponent: BridgeComponent {
    override class var name: String { "button" }

    override func onReceive(message: Message) {
        guard let viewController = delegate?.destination as? UIViewController,
              let data: MessageData = message.data() else { return }
        let action = UIAction { [unowned self] _ in
            self.reply(to: "connect")
        }
        viewController.navigationItem.rightBarButtonItem = UIBarButtonItem(title: data.title, primaryAction: action)
    }
}

private extension ButtonComponent {
    struct MessageData: Decodable {
        let title: String
    }
}
