package dev.hotwireskills.example

import android.app.Application
import com.masilotti.bridgecomponents.shared.Bridgework
import dev.hotwire.core.bridge.BridgeComponentFactory
import dev.hotwire.core.bridge.KotlinXJsonConverter
import dev.hotwire.core.config.Hotwire
import dev.hotwire.core.turbo.config.PathConfiguration
import dev.hotwire.navigation.config.registerBridgeComponents
import dev.hotwire.navigation.config.registerFragmentDestinations
import dev.hotwire.navigation.fragments.HotwireWebBottomSheetFragment
import dev.hotwire.navigation.fragments.HotwireWebFragment

class ExampleApplication : Application() {
    override fun onCreate() {
        super.onCreate()

        // The screens the path configuration's uris name: web pages, and web pages in a modal sheet.
        Hotwire.registerFragmentDestinations(HotwireWebFragment::class, HotwireWebBottomSheetFragment::class)
        // The native halves of the page's bridge components: joemasilotti/bridge-components' (alert, button, form,
        // haptic, menu, review-prompt, search, share, theme, toast), and the app's own passkey and session
        // (src/controllers/bridge/ and src/controllers/index.ts on the web).
        Hotwire.registerBridgeComponents(
            *Bridgework.coreComponents,
            BridgeComponentFactory("passkey", ::PasskeyComponent),
            BridgeComponentFactory("session", ::SessionComponent),
        )
        Hotwire.config.jsonConverter = KotlinXJsonConverter()
        Hotwire.config.webViewDebuggingEnabled = BuildConfig.DEBUG

        // How each address opens: the copy in the app first, then the server's, which can change without a release.
        Hotwire.loadPathConfiguration(
            context = this,
            location = PathConfiguration.Location(
                assetFilePath = "configurations/android_v1.json",
                remoteFileUrl = "${BuildConfig.HOTWIRE_URL}/configurations/android_v1.json",
            ),
        )
    }
}
