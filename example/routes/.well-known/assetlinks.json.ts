import { defineHandler } from "void";
import { env } from "void/env";

// Android Digital Asset Links for native Credential Manager Passkeys in Hotwire Native Android.
export const GET = defineHandler((c) => {
  const fingerprints = env.ANDROID_SHA256_FINGERPRINT ? [env.ANDROID_SHA256_FINGERPRINT] : [];
  return c.json([
    {
      relation: [
        "delegate_permission/common.handle_all_urls",
        "delegate_permission/common.get_login_creds",
      ],
      target: {
        namespace: "android_app",
        package_name: "dev.hotwireskills.example",
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ]);
});
