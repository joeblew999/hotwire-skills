import HotwireNative
import UIKit

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    // A native tab bar, each tab with its own navigation stack: the app's version of the web's navbar and dock.
    private let tabBarController = HotwireTabBarController()
    /// Whom the pages are for, as the last one to load said (SessionComponent): nil until one has.
    private var user: String?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = tabBarController
        window?.makeKeyAndVisible()
        tabBarController.load(tabs)
        NotificationCenter.default.addObserver(self, selector: #selector(pageLoaded(_:)), name: SessionComponent.pageLoaded, object: nil)
    }

    /// Each tab has the page it loaded, for whoever was signed in then. So when a page is for someone else than the
    /// page before it was (someone signed in or out, on that page's tab), the other tabs load theirs again.
    @objc private func pageLoaded(_ notification: Notification) {
        let user = notification.userInfo?["user"] as? String ?? ""
        let changed = self.user != nil && self.user != user
        self.user = user
        guard changed else { return }
        let from = notification.object as? UINavigationController
        for tab in tabs {
            guard let navigator = tabBarController.navigator(for: tab) else { continue }
            if navigator.rootViewController === from || navigator.modalRootViewController === from { continue }
            navigator.reload()
        }
    }
}

/// The web app's top-level pages, as src/components/nav.tsx lists them for the navbar and dock (which the app leaves out).
private let tabs = [
    HotwireTab(title: "Messages", image: UIImage(systemName: "bubble.left.and.bubble.right"), url: rootURL),
    HotwireTab(title: "About", image: UIImage(systemName: "info.circle"), url: rootURL.appending(path: "about")),
    HotwireTab(title: "Account", image: UIImage(systemName: "person.crop.circle"), url: rootURL.appending(path: "account")),
]
