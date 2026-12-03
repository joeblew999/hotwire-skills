package dev.hotwireskills.keeper

import android.content.Context
import android.util.Base64
import androidx.credentials.provider.CallingAppInfo
import org.json.JSONArray
import org.json.JSONObject
import java.math.BigInteger
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.Signature
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec
import java.security.spec.PKCS8EncodedKeySpec

// The passkeys this app keeps, and the two answers WebAuthn has for one: made (an attestation) and used (an
// assertion), as JSON, the form Credential Manager hands the asking app (https://www.w3.org/TR/webauthn-3/).

private const val BASE64_URL = Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP

fun ByteArray.base64Url(): String = Base64.encodeToString(this, BASE64_URL)

fun String.base64UrlBytes(): ByteArray = Base64.decode(this, BASE64_URL)

private fun sha256(bytes: ByteArray): ByteArray = MessageDigest.getInstance("SHA-256").digest(bytes)

/** One passkey: for a user of a site (its rpId), with the private key that proves it, and when it was made or
 * last signed with. */
class Passkey(
    val id: String,
    val rpId: String,
    val userId: String,
    val userName: String,
    val privateKey: String,
    val usedAt: Long,
)

/** Kept in the app's own preferences, one entry for each passkey's id. */
class Passkeys(context: Context) {
    private val kept = context.getSharedPreferences("passkeys", Context.MODE_PRIVATE)

    /** A site's passkeys, the latest used first. */
    fun of(rpId: String): List<Passkey> =
        kept.all.keys.mapNotNull(::get).filter { it.rpId == rpId }.sortedByDescending { it.usedAt }

    fun get(id: String): Passkey? {
        val json = JSONObject(kept.getString(id, null) ?: return null)
        return Passkey(
            id,
            json.getString("rpId"),
            json.getString("userId"),
            json.getString("userName"),
            json.getString("privateKey"),
            json.optLong("usedAt"),
        )
    }

    /** Keeps a passkey, as used now. */
    fun keep(passkey: Passkey) {
        kept.edit()
            .putString(
                passkey.id,
                JSONObject()
                    .put("rpId", passkey.rpId)
                    .put("userId", passkey.userId)
                    .put("userName", passkey.userName)
                    .put("privateKey", passkey.privateKey)
                    .put("usedAt", System.currentTimeMillis())
                    .toString(),
            )
            .apply()
    }

    /** A new passkey, with its public key, which only the site keeps. */
    fun make(rpId: String, userId: String, userName: String): Pair<Passkey, ECPublicKey> {
        val pair = KeyPairGenerator.getInstance("EC").run {
            initialize(ECGenParameterSpec("secp256r1"))
            generateKeyPair()
        }
        val id = ByteArray(16).also(SecureRandom()::nextBytes).base64Url()
        val passkey = Passkey(id, rpId, userId, userName, pair.private.encoded.base64Url(), System.currentTimeMillis())
        keep(passkey)
        return passkey to pair.public as ECPublicKey
    }
}

/** Who asks. An app is named by its signing certificate, as Android's own keepers name it: the site accepts this
 * origin for its app (auth.ts, ANDROID_SHA256_FINGERPRINT). */
fun appOrigin(app: CallingAppInfo): String =
    "android:apk-key-hash:" + sha256(app.signingInfo.apkContentsSigners[0].toByteArray()).base64Url()

/** What was asked, where, and by whom: signed with the passkey, and checked by the site. */
private fun clientData(type: String, challenge: String, app: CallingAppInfo): ByteArray =
    JSONObject()
        .put("type", type)
        .put("challenge", challenge)
        .put("origin", appOrigin(app))
        .put("crossOrigin", false)
        .put("androidPackageName", app.packageName)
        .toString()
        .toByteArray()

/** A CBOR byte string's head, for its length. */
private fun bytesHead(length: Int): ByteArray = when {
    length < 24 -> byteArrayOf((0x40 + length).toByte())
    length < 256 -> byteArrayOf(0x58, length.toByte())
    else -> byteArrayOf(0x59, (length shr 8).toByte(), length.toByte())
}

/** A P-256 public key as COSE writes it: kty 2 (EC), alg -7 (ES256), crv 1 (P-256), x, y. */
private fun coseKey(key: ECPublicKey): ByteArray {
    fun coordinate(number: BigInteger): ByteArray {
        val bytes = number.toByteArray()
        return if (bytes.size >= 32) bytes.copyOfRange(bytes.size - 32, bytes.size) else ByteArray(32 - bytes.size) + bytes
    }
    return byteArrayOf(0xA5.toByte(), 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20) +
        coordinate(key.w.affineX) + byteArrayOf(0x22, 0x58, 0x20) + coordinate(key.w.affineY)
}

// The authenticator data's flags: the user was there, the user was verified, a new passkey's data follows.
private const val PRESENT = 0x01
private const val VERIFIED = 0x04
private const val ATTESTED = 0x40

/** Makes a passkey for the site's request (PublicKeyCredentialCreationOptions), and answers with its attestation:
 * of the format "none", as a passkey kept by software has no maker to vouch for it. */
fun register(request: JSONObject, app: CallingAppInfo, passkeys: Passkeys): String {
    val rpId = request.getJSONObject("rp").getString("id")
    val user = request.getJSONObject("user")
    val (passkey, publicKey) = passkeys.make(rpId, user.getString("id"), user.getString("name"))
    val id = passkey.id.base64UrlBytes()
    val client = clientData("webauthn.create", request.getString("challenge"), app)
    // The site's name hashed, the flags, a counter (none), then the new passkey: the keeper's model (none), the
    // passkey's id and its public key.
    val authenticator = sha256(rpId.toByteArray()) +
        byteArrayOf((PRESENT or VERIFIED or ATTESTED).toByte()) + ByteArray(4) +
        ByteArray(16) + byteArrayOf((id.size shr 8).toByte(), id.size.toByte()) + id + coseKey(publicKey)
    // CBOR: { "fmt": "none", "attStmt": {}, "authData": <bytes> }.
    val attestation = byteArrayOf(0xA3.toByte(), 0x63) + "fmt".toByteArray() +
        byteArrayOf(0x64) + "none".toByteArray() +
        byteArrayOf(0x67) + "attStmt".toByteArray() + byteArrayOf(0xA0.toByte()) +
        byteArrayOf(0x68) + "authData".toByteArray() + bytesHead(authenticator.size) + authenticator
    return JSONObject()
        .put("id", passkey.id)
        .put("rawId", passkey.id)
        .put("type", "public-key")
        .put("authenticatorAttachment", "platform")
        .put(
            "response",
            JSONObject()
                .put("clientDataJSON", client.base64Url())
                .put("attestationObject", attestation.base64Url())
                .put("authenticatorData", authenticator.base64Url())
                .put("transports", JSONArray().put("internal"))
                .put("publicKeyAlgorithm", -7)
                .put("publicKey", publicKey.encoded.base64Url()),
        )
        .put("clientExtensionResults", JSONObject())
        .toString()
}

/** Signs the site's request (PublicKeyCredentialRequestOptions) with a passkey: its assertion. */
fun sign(request: JSONObject, passkey: Passkey, app: CallingAppInfo): String {
    val client = clientData("webauthn.get", request.getString("challenge"), app)
    val authenticator = sha256(passkey.rpId.toByteArray()) + byteArrayOf((PRESENT or VERIFIED).toByte()) + ByteArray(4)
    val key = KeyFactory.getInstance("EC").generatePrivate(PKCS8EncodedKeySpec(passkey.privateKey.base64UrlBytes()))
    val signature = Signature.getInstance("SHA256withECDSA").run {
        initSign(key)
        update(authenticator + sha256(client))
        sign()
    }
    return JSONObject()
        .put("id", passkey.id)
        .put("rawId", passkey.id)
        .put("type", "public-key")
        .put("authenticatorAttachment", "platform")
        .put(
            "response",
            JSONObject()
                .put("clientDataJSON", client.base64Url())
                .put("authenticatorData", authenticator.base64Url())
                .put("signature", signature.base64Url())
                .put("userHandle", passkey.userId),
        )
        .put("clientExtensionResults", JSONObject())
        .toString()
}
