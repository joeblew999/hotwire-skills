package dev.hotwireskills.example

import androidx.credentials.CreatePublicKeyCredentialRequest
import androidx.credentials.CreatePublicKeyCredentialResponse
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetPublicKeyCredentialOption
import androidx.credentials.PublicKeyCredential
import androidx.credentials.exceptions.CreateCredentialCancellationException
import androidx.credentials.exceptions.CreateCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.lifecycle.lifecycleScope
import dev.hotwire.core.bridge.BridgeComponent
import dev.hotwire.core.bridge.BridgeDelegate
import dev.hotwire.core.bridge.Message
import dev.hotwire.navigation.destinations.HotwireDestination
import kotlinx.coroutines.launch
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/**
 * The native half of the "passkey" bridge component (src/controllers/bridge/passkey_controller.ts):
 * invokes Android Credential Manager so Passkeys work natively inside Hotwire Native while keeping
 * session cookies in the WebView.
 */
class PasskeyComponent(
    name: String,
    private val delegate: BridgeDelegate<HotwireDestination>,
) : BridgeComponent<HotwireDestination>(name, delegate) {

    override fun onReceive(message: Message) {
        val data = message.data<MessageData>() ?: return
        when (message.event) {
            "authenticate" -> startAuthentication(data.optionsJson)
            "register" -> startRegistration(data.optionsJson)
        }
    }

    private fun startAuthentication(optionsJson: String) {
        val fragment = delegate.destination.fragment
        val activity = fragment.activity ?: run {
            replyTo("authenticate", ReplyData(error = "No active screen for passkey sign-in."))
            return
        }
        val credentialManager = CredentialManager.create(activity)
        val request = GetCredentialRequest(listOf(GetPublicKeyCredentialOption(optionsJson)))

        fragment.lifecycleScope.launch {
            try {
                val result = credentialManager.getCredential(activity, request)
                val credential = result.credential
                if (credential is PublicKeyCredential) {
                    replyTo(
                        "authenticate",
                        ReplyData(credentialJson = credential.authenticationResponseJson),
                    )
                } else {
                    replyTo("authenticate", ReplyData(error = "Unsupported credential response."))
                }
            } catch (_: GetCredentialCancellationException) {
                replyTo(
                    "authenticate",
                    ReplyData(error = "Passkey cancelled. You can sign in with an email code instead."),
                )
            } catch (_: GetCredentialException) {
                replyTo(
                    "authenticate",
                    ReplyData(
                        error = "Native passkeys require Digital Asset Links on a real domain. Use email code in local dev.",
                    ),
                )
            }
        }
    }

    private fun startRegistration(optionsJson: String) {
        val fragment = delegate.destination.fragment
        val activity = fragment.activity ?: run {
            replyTo("register", ReplyData(error = "No active screen for passkey registration."))
            return
        }
        val credentialManager = CredentialManager.create(activity)
        val request = CreatePublicKeyCredentialRequest(optionsJson)

        fragment.lifecycleScope.launch {
            try {
                val result = credentialManager.createCredential(activity, request)
                if (result is CreatePublicKeyCredentialResponse) {
                    replyTo(
                        "register",
                        ReplyData(credentialJson = result.registrationResponseJson),
                    )
                } else {
                    replyTo("register", ReplyData(error = "Unsupported passkey registration response."))
                }
            } catch (_: CreateCredentialCancellationException) {
                replyTo(
                    "register",
                    ReplyData(error = "Passkey registration cancelled."),
                )
            } catch (_: CreateCredentialException) {
                replyTo(
                    "register",
                    ReplyData(
                        error = "Native passkeys require Digital Asset Links on a real domain. Register from a web browser in local dev.",
                    ),
                )
            }
        }
    }

    @Serializable
    data class MessageData(
        @SerialName("optionsJson") val optionsJson: String,
        @SerialName("rpId") val rpId: String = "",
    )

    @Serializable
    data class ReplyData(
        @SerialName("credentialJson") val credentialJson: String? = null,
        @SerialName("error") val error: String? = null,
    )
}
