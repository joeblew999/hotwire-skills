import HotwireNative
import UIKit

/// The native half of the "session" bridge component (src/controllers/bridge/session_controller.ts): each page says
/// whom it was made for, and SceneDelegate loads the other tabs again when that changes.
final class SessionComponent: BridgeComponent {
    override class var name: String { "session" }

    /// A page has loaded. `object` is the navigation controller it is in, and `userInfo["user"]` whom it is for:
    /// "" for no one.
    static let pageLoaded = Notification.Name("SessionComponent.pageLoaded")

    override func onReceive(message: Message) {
        guard message.event == "connect", let data: MessageData = message.data() else { return }
        let navigationController = (delegate?.destination as? UIViewController)?.navigationController
        NotificationCenter.default.post(name: Self.pageLoaded, object: navigationController, userInfo: ["user": data.user])
    }
}

private struct MessageData: Decodable {
    let user: String
}
