package dev.hotwireskills.keeper

import android.app.PendingIntent
import android.content.Intent
import android.os.CancellationSignal
import android.os.OutcomeReceiver
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.CreateCredentialException
import androidx.credentials.exceptions.CreateCredentialUnknownException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.provider.BeginCreateCredentialRequest
import androidx.credentials.provider.BeginCreateCredentialResponse
import androidx.credentials.provider.BeginCreatePublicKeyCredentialRequest
import androidx.credentials.provider.BeginGetCredentialRequest
import androidx.credentials.provider.BeginGetCredentialResponse
import androidx.credentials.provider.BeginGetPublicKeyCredentialOption
import androidx.credentials.provider.CreateEntry
import androidx.credentials.provider.CredentialProviderService
import androidx.credentials.provider.ProviderClearCredentialStateRequest
import androidx.credentials.provider.PublicKeyCredentialEntry
import org.json.JSONObject
import java.time.Instant

/**
 * What Android asks first, for its sheet: where a new passkey could be kept, and which kept passkeys fit a
 * sign-in. Each answer is an entry with an intent, which Android sends when the entry is chosen (KeeperActivity).
 */
class KeeperService : CredentialProviderService() {
    private var intents = 0

    /** An intent of its own for each entry, which Android adds the request to: so it can be changed. */
    private fun chosen(action: String, passkey: String? = null): PendingIntent =
        PendingIntent.getActivity(
            this,
            intents++,
            Intent(this, KeeperActivity::class.java).setAction(action).putExtra(KeeperActivity.PASSKEY, passkey),
            PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )

    override fun onBeginCreateCredentialRequest(
        request: BeginCreateCredentialRequest,
        cancellationSignal: CancellationSignal,
        callback: OutcomeReceiver<BeginCreateCredentialResponse, CreateCredentialException>,
    ) {
        if (request !is BeginCreatePublicKeyCredentialRequest) {
            callback.onError(CreateCredentialUnknownException("Test passkeys keeps passkeys only."))
            return
        }
        callback.onResult(
            BeginCreateCredentialResponse(listOf(CreateEntry("This emulator", chosen(KeeperActivity.MAKE)))),
        )
    }

    override fun onBeginGetCredentialRequest(
        request: BeginGetCredentialRequest,
        cancellationSignal: CancellationSignal,
        callback: OutcomeReceiver<BeginGetCredentialResponse, GetCredentialException>,
    ) {
        val passkeys = Passkeys(this)
        val entries = request.beginGetCredentialOptions
            .filterIsInstance<BeginGetPublicKeyCredentialOption>()
            .flatMap { option ->
                val asked = JSONObject(option.requestJson)
                // The site may name the passkeys it takes; with none named, any of its own.
                val named = asked.optJSONArray("allowCredentials")
                val ids = (0 until (named?.length() ?: 0)).map { named!!.getJSONObject(it).getString("id") }
                passkeys.of(asked.optString("rpId"))
                    .filter { ids.isEmpty() || it.id in ids }
                    .map { passkey ->
                        PublicKeyCredentialEntry.Builder(
                            this,
                            passkey.userName,
                            chosen(KeeperActivity.USE, passkey.id),
                            option,
                        )
                            // Android lists the latest used first: a new passkey is on top.
                            .setLastUsedTime(Instant.ofEpochMilli(passkey.usedAt))
                            .build()
                    }
            }
        callback.onResult(BeginGetCredentialResponse(entries))
    }

    override fun onClearCredentialStateRequest(
        request: ProviderClearCredentialStateRequest,
        cancellationSignal: CancellationSignal,
        callback: OutcomeReceiver<Void?, ClearCredentialException>,
    ) {
        callback.onResult(null)
    }
}
