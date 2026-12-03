import HotwireNative
import UIKit

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    // A native tab bar, each tab with its own navigation stack: the app's version of the web's navbar and dock.
    private let tabBarController = HotwireTabBarController()

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = tabBarController
        window?.makeKeyAndVisible()
        tabBarController.load(tabs)
    }
}

/// The web app's top-level pages, as src/components/nav.tsx lists them for the navbar and dock (which the app leaves out).
private let tabs = [
    HotwireTab(title: "Messages", image: UIImage(systemName: "bubble.left.and.bubble.right"), url: rootURL),
    HotwireTab(title: "About", image: UIImage(systemName: "info.circle"), url: rootURL.appending(path: "about")),
    HotwireTab(title: "Account", image: UIImage(systemName: "person.crop.circle"), url: rootURL.appending(path: "account")),
]
