package dev.hotwireskills.example

import dev.hotwire.core.bridge.BridgeComponent
import dev.hotwire.core.bridge.BridgeDelegate
import dev.hotwire.core.bridge.Message
import dev.hotwire.navigation.destinations.HotwireDestination
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/**
 * The native half of the "session" bridge component (src/controllers/bridge/session_controller.ts): each page says
 * whom it was made for, and MainActivity loads the other tabs again when that changes.
 */
class SessionComponent(
    name: String,
    private val delegate: BridgeDelegate<HotwireDestination>,
) : BridgeComponent<HotwireDestination>(name, delegate) {

    override fun onReceive(message: Message) {
        if (message.event != "connect") return
        val data = message.data<MessageData>() ?: return
        val destination = delegate.destination
        val activity = destination.fragment.activity as? MainActivity ?: return
        activity.runOnUiThread { activity.pageLoaded(data.user, destination.navigator) }
    }

    @Serializable
    data class MessageData(
        @SerialName("user") val user: String,
    )
}
