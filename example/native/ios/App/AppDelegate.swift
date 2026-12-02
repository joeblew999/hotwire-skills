import HotwireNative
import UIKit

/// Where the app's pages are: the HOTWIRE_URL it was built with (`vp run ios` gives the dev server's, or the
/// deployed app's).
let rootURL = URL(string: Bundle.main.object(forInfoDictionaryKey: "HotwireURL") as? String ?? "")!

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // How each address opens: the copy in the app first, then the server's, which can change without a release.
        Hotwire.loadPathConfiguration(from: [
            .file(Bundle.main.url(forResource: "ios_v1", withExtension: "json")!),
            .server(rootURL.appending(path: "configurations/ios_v1.json")),
        ])
        // The native halves of the page's bridge components (src/controllers/bridge/ on the web).
        Hotwire.registerBridgeComponents([ButtonComponent.self, PasskeyComponent.self])
        Hotwire.config.showDoneButtonOnModals = true
        return true
    }

    func application(_ application: UIApplication, configurationForConnecting connectingSceneSession: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        UISceneConfiguration(name: "Default Configuration", sessionRole: connectingSceneSession.role)
    }
}
