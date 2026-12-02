import { defineEnv, string } from "void/env";

// All keys are optional or have defaults so local dev, tests, and deploys work without extra secret setup.
export default defineEnv({
  // Apple Developer Team ID for /.well-known/apple-app-site-association (webcredentials).
  APPLE_TEAM_ID: string().default("XXXXXXXXXX"),
  // Android signing certificate SHA-256 fingerprint (colon-separated hex) for /.well-known/assetlinks.json
  // and native Android Credential Manager origin verification.
  ANDROID_SHA256_FINGERPRINT: string().optional(),
});
