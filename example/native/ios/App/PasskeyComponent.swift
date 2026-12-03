import AuthenticationServices
import Foundation
import HotwireNative
import UIKit

/// The native half of the "passkey" bridge component (src/controllers/bridge/passkey_controller.ts):
/// delegates WebAuthn registration and assertion to Apple's ASAuthorizationController so Face ID /
/// Touch ID / iCloud Keychain work inside Hotwire Native while keeping session cookies in the WebView.
final class PasskeyComponent: BridgeComponent {
    override class var name: String { "passkey" }

    private var authorization: PasskeyAuthorization?

    override func onReceive(message: Message) {
        guard let data: MessageData = message.data() else { return }
        switch message.event {
        case "authenticate":
            startAuthentication(optionsJson: data.optionsJson, rpId: data.rpId)
        case "register":
            startRegistration(optionsJson: data.optionsJson, rpId: data.rpId)
        default:
            break
        }
    }

    private func startAuthentication(optionsJson: String, rpId: String) {
        guard let json = parseJSON(optionsJson),
              let challengeStr = json["challenge"] as? String,
              let challenge = Data(base64URLEncoded: challengeStr)
        else {
            reply(to: "authenticate", with: ReplyData(credentialJson: nil, error: "Invalid passkey challenge."))
            return
        }

        let effectiveRpId = (json["rpId"] as? String) ?? rpId
        let provider = ASAuthorizationPlatformPublicKeyCredentialProvider(relyingPartyIdentifier: effectiveRpId)
        let request = provider.createCredentialAssertionRequest(challenge: challenge)

        if let allowList = json["allowCredentials"] as? [[String: Any]] {
            request.allowedCredentials = allowList.compactMap { entry in
                guard let id = entry["id"] as? String, let data = Data(base64URLEncoded: id) else { return nil }
                return ASAuthorizationPlatformPublicKeyCredentialDescriptor(credentialID: data)
            }
        }

        perform(request: request, event: "authenticate")
    }

    private func startRegistration(optionsJson: String, rpId: String) {
        guard let json = parseJSON(optionsJson),
              let challengeStr = json["challenge"] as? String,
              let challenge = Data(base64URLEncoded: challengeStr),
              let user = json["user"] as? [String: Any],
              let userIdStr = user["id"] as? String,
              let userId = Data(base64URLEncoded: userIdStr),
              let userName = user["name"] as? String
        else {
            reply(to: "register", with: ReplyData(credentialJson: nil, error: "Invalid passkey registration options."))
            return
        }

        let rp = json["rp"] as? [String: Any]
        let effectiveRpId = (rp?["id"] as? String) ?? rpId
        let provider = ASAuthorizationPlatformPublicKeyCredentialProvider(relyingPartyIdentifier: effectiveRpId)
        let request = provider.createCredentialRegistrationRequest(
            challenge: challenge,
            name: userName,
            userID: userId
        )

        perform(request: request, event: "register")
    }

    private func perform(request: ASAuthorizationRequest, event: String) {
        let anchor = (delegate?.destination as? UIViewController)?.view.window
        let authorization = PasskeyAuthorization(anchor: anchor) { [weak self] reply in
            self?.authorization = nil
            self?.reply(to: event, with: reply)
        }
        self.authorization = authorization
        authorization.perform(request)
    }

    private func parseJSON(_ raw: String) -> [String: Any]? {
        guard let data = raw.data(using: .utf8) else { return nil }
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }
}

/// Asks the system for the passkey and turns its answer into the JSON Better Auth verifies. Apple's authorization
/// delegate must be an NSObject, which a bridge component is not, so this object is the delegate, kept by the
/// component until it answers.
private final class PasskeyAuthorization: NSObject, ASAuthorizationControllerDelegate,
    ASAuthorizationControllerPresentationContextProviding
{
    private let anchor: UIWindow?
    private let completion: (ReplyData) -> Void
    private var controller: ASAuthorizationController?

    init(anchor: UIWindow?, completion: @escaping (ReplyData) -> Void) {
        self.anchor = anchor
        self.completion = completion
    }

    func perform(_ request: ASAuthorizationRequest) {
        let controller = ASAuthorizationController(authorizationRequests: [request])
        controller.delegate = self
        controller.presentationContextProvider = self
        self.controller = controller
        controller.performRequests()
    }

    func authorizationController(
        controller: ASAuthorizationController,
        didCompleteWithAuthorization authorization: ASAuthorization
    ) {
        if let assertion = authorization.credential as? ASAuthorizationPlatformPublicKeyCredentialAssertion {
            var response: [String: Any] = [
                "clientDataJSON": assertion.rawClientDataJSON.base64URLEncodedString(),
                "authenticatorData": assertion.rawAuthenticatorData.base64URLEncodedString(),
                "signature": assertion.signature.base64URLEncodedString(),
            ]
            if let userID = assertion.userID {
                response["userHandle"] = userID.base64URLEncodedString()
            }
            finish(credentialID: assertion.credentialID, response: response)
            return
        }
        if let registration = authorization.credential as? ASAuthorizationPlatformPublicKeyCredentialRegistration {
            var response: [String: Any] = [
                "clientDataJSON": registration.rawClientDataJSON.base64URLEncodedString(),
            ]
            if let attestation = registration.rawAttestationObject {
                response["attestationObject"] = attestation.base64URLEncodedString()
            }
            finish(credentialID: registration.credentialID, response: response)
            return
        }
        completion(ReplyData(credentialJson: nil, error: "Unsupported credential response."))
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        let nsError = error as NSError
        let cancelled = nsError.domain == ASAuthorizationError.errorDomain
            && nsError.code == ASAuthorizationError.canceled.rawValue
        // What iOS says is the reason: an app its domain does not name, no Face ID or passcode on the device, a
        // passkey that is already there.
        let reason = nsError.localizedFailureReason ?? nsError.localizedDescription
        let message = cancelled
            ? "Passkey cancelled. You can sign in with an email code instead."
            : "iOS gave no passkey (\(nsError.code)): \(reason)"
        completion(ReplyData(credentialJson: nil, error: message))
    }

    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        if let anchor { return anchor }
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        return scenes.flatMap(\.windows).first(where: \.isKeyWindow) ?? ASPresentationAnchor()
    }

    private func finish(credentialID: Data, response: [String: Any]) {
        let id = credentialID.base64URLEncodedString()
        let payload: [String: Any] = [
            "id": id,
            "rawId": id,
            "type": "public-key",
            "authenticatorAttachment": "platform",
            "response": response,
            "clientExtensionResults": [String: Any](),
        ]
        guard let data = try? JSONSerialization.data(withJSONObject: payload),
              let json = String(data: data, encoding: .utf8)
        else {
            completion(ReplyData(credentialJson: nil, error: "Could not encode passkey response."))
            return
        }
        completion(ReplyData(credentialJson: json, error: nil))
    }
}

private struct MessageData: Decodable {
    let optionsJson: String
    let rpId: String
}

private struct ReplyData: Encodable {
    let credentialJson: String?
    let error: String?
}

private extension Data {
    init?(base64URLEncoded string: String) {
        var base64 = string
            .replacingOccurrences(of: "-", with: "+")
            .replacingOccurrences(of: "_", with: "/")
        let remainder = base64.count % 4
        if remainder > 0 {
            base64.append(String(repeating: "=", count: 4 - remainder))
        }
        self.init(base64Encoded: base64)
    }

    func base64URLEncodedString() -> String {
        base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}
