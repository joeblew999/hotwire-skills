package dev.hotwireskills.example

import android.os.Bundle
import android.view.View
import androidx.activity.enableEdgeToEdge
import dev.hotwire.navigation.activities.HotwireActivity
import dev.hotwire.navigation.navigator.NavigatorConfiguration
import dev.hotwire.navigation.tabs.HotwireBottomNavigationController
import dev.hotwire.navigation.tabs.HotwireBottomTab
import dev.hotwire.navigation.tabs.navigatorConfigurations
import dev.hotwire.navigation.util.applyDefaultImeWindowInsets

class MainActivity : HotwireActivity() {
    // A native tab bar, each tab with its own navigation stack: the app's version of the web's navbar and dock.
    private lateinit var bottomNavigationController: HotwireBottomNavigationController

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        findViewById<View>(R.id.root).applyDefaultImeWindowInsets()

        bottomNavigationController = HotwireBottomNavigationController(this, findViewById(R.id.bottom_nav))
        bottomNavigationController.load(tabs)
    }

    override fun navigatorConfigurations() = tabs.navigatorConfigurations
}

// The web app's top-level pages, as src/views/nav.tsx lists them for the navbar and dock (which the app leaves out).
private val tabs = listOf(
    HotwireBottomTab(
        title = "Messages",
        iconResId = R.drawable.ic_tab_messages,
        configuration = NavigatorConfiguration(
            name = "messages",
            startLocation = BuildConfig.HOTWIRE_URL,
            navigatorHostId = R.id.messages_nav_host,
        ),
    ),
    HotwireBottomTab(
        title = "About",
        iconResId = R.drawable.ic_tab_about,
        configuration = NavigatorConfiguration(
            name = "about",
            startLocation = "${BuildConfig.HOTWIRE_URL}/about",
            navigatorHostId = R.id.about_nav_host,
        ),
    ),
    HotwireBottomTab(
        title = "Account",
        iconResId = R.drawable.ic_tab_account,
        configuration = NavigatorConfiguration(
            name = "account",
            startLocation = "${BuildConfig.HOTWIRE_URL}/account",
            navigatorHostId = R.id.account_nav_host,
        ),
    ),
)
