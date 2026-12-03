import type { Context } from "hono";
import type { CloudEnv } from "void";
import { getAuth } from "void/auth";
import { PasskeyList } from "./components/account.tsx";
import { Stream } from "./turbo.tsx";

// What the passkeys' routes share (routes/account/passkeys/): docs/sign-in.md.

/** The signed-in user's passkeys, from Better Auth. */
export const listPasskeys = (c: Context<CloudEnv>) =>
  getAuth(c).api.listPasskeys({ headers: c.req.raw.headers });

// Better Auth refuses to change a passkey that is gone, as one removed meanwhile on another device is. Such a change
// answers as a removal would: null here. Any other refusal stands.
export async function goneOrThrow(c: Context<CloudEnv>, id: string, error: unknown): Promise<null> {
  const passkeys = await listPasskeys(c);
  if (passkeys.some((item) => item.id === id)) {
    throw error;
  }
  return null;
}

// What the user's pages show once a passkey is gone: its row removed, or, after the last one, the empty list.
export async function passkeyRemoved(c: Context<CloudEnv>, id: string) {
  const passkeys = await listPasskeys(c);
  return passkeys.length === 0 ? (
    <Stream action="replace" target="passkeys">
      <PasskeyList passkeys={[]} />
    </Stream>
  ) : (
    <Stream action="remove" target={`passkey_${id}`} />
  );
}
