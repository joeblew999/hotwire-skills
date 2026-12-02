package dev.hotwireskills.example

import android.view.Menu
import android.view.MenuItem
import dev.hotwire.core.bridge.BridgeComponent
import dev.hotwire.core.bridge.BridgeDelegate
import dev.hotwire.core.bridge.Message
import dev.hotwire.navigation.destinations.HotwireDestination
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/**
 * The native half of the "button" bridge component (src/controllers/bridge/button_controller.ts): a button in the
 * toolbar with the page's title for it, which taps the page's link.
 */
class ButtonComponent(
    name: String,
    private val delegate: BridgeDelegate<HotwireDestination>,
) : BridgeComponent<HotwireDestination>(name, delegate) {

    private val itemId = 37

    override fun onReceive(message: Message) {
        if (message.event != "connect") return
        val data = message.data<MessageData>() ?: return
        val menu = delegate.destination.toolbarForNavigation()?.menu ?: return
        menu.removeItem(itemId)
        menu.add(Menu.NONE, itemId, 999, data.title).apply {
            setShowAsAction(MenuItem.SHOW_AS_ACTION_ALWAYS)
            setOnMenuItemClickListener { replyTo("connect") }
        }
    }

    @Serializable
    data class MessageData(@SerialName("title") val title: String)
}
