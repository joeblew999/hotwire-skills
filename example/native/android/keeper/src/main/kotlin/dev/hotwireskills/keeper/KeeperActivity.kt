package dev.hotwireskills.keeper

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import androidx.credentials.CreatePublicKeyCredentialRequest
import androidx.credentials.CreatePublicKeyCredentialResponse
import androidx.credentials.GetCredentialResponse
import androidx.credentials.GetPublicKeyCredentialOption
import androidx.credentials.PublicKeyCredential
import androidx.credentials.exceptions.CreateCredentialUnknownException
import androidx.credentials.exceptions.GetCredentialUnknownException
import androidx.credentials.provider.PendingIntentHandler
import org.json.JSONObject

/**
 * What Android opens when the keeper is chosen in its sheet, with the asking app's request: it makes the passkey
 * or signs with one, answers, and closes. No screen and no finger: an emulator's keeper, never a phone's.
 */
class KeeperActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val answer = Intent()
        when (intent.action) {
            MAKE -> make(answer)
            USE -> use(answer)
        }
        setResult(RESULT_OK, answer)
        finish()
    }

    private fun make(answer: Intent) {
        try {
            val request = checkNotNull(PendingIntentHandler.retrieveProviderCreateCredentialRequest(intent)) {
                "Android sent no request."
            }
            val asked = request.callingRequest as CreatePublicKeyCredentialRequest
            val made = register(JSONObject(asked.requestJson), request.callingAppInfo, Passkeys(this))
            PendingIntentHandler.setCreateCredentialResponse(answer, CreatePublicKeyCredentialResponse(made))
        } catch (error: Exception) {
            PendingIntentHandler.setCreateCredentialException(
                answer,
                CreateCredentialUnknownException("Test passkeys: ${error.message}"),
            )
        }
    }

    private fun use(answer: Intent) {
        try {
            val request = checkNotNull(PendingIntentHandler.retrieveProviderGetCredentialRequest(intent)) {
                "Android sent no request."
            }
            val asked = request.credentialOptions.filterIsInstance<GetPublicKeyCredentialOption>().first()
            val passkeys = Passkeys(this)
            val passkey = checkNotNull(passkeys.get(intent.getStringExtra(PASSKEY) ?: "")) {
                "The passkey is not kept here."
            }
            val signed = sign(JSONObject(asked.requestJson), passkey, request.callingAppInfo)
            passkeys.keep(passkey)
            PendingIntentHandler.setGetCredentialResponse(answer, GetCredentialResponse(PublicKeyCredential(signed)))
        } catch (error: Exception) {
            PendingIntentHandler.setGetCredentialException(
                answer,
                GetCredentialUnknownException("Test passkeys: ${error.message}"),
            )
        }
    }

    companion object {
        const val MAKE = "dev.hotwireskills.keeper.MAKE"
        const val USE = "dev.hotwireskills.keeper.USE"
        const val PASSKEY = "passkey"
    }
}
