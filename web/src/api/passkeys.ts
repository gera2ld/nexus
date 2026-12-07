import { t } from "@/i18n";
import { api, ApiError, token, unwrap, type Account } from "./client";

/** Whether this browser can use passkeys here; browsers offer them only on secure pages (HTTPS or localhost). */
export const passkeysSupported =
  typeof PublicKeyCredential !== "undefined" && typeof PublicKeyCredential.parseRequestOptionsFromJSON === "function";

/** The browser's passkey errors in plain words; undefined when the user just closed its window. */
function explain(e: unknown): Error | undefined {
  if (!(e instanceof DOMException)) return e as Error;
  if (e.name === "NotAllowedError" || e.name === "AbortError") return undefined;
  if (e.name === "SecurityError") return new Error(t.passkeys.wrongAddress(location.origin));
  if (e.name === "InvalidStateError") return new Error(t.passkeys.already);
  return e;
}

// Sign-in isn't in the OpenAPI document: it answers as PocketBase's own does.
async function post<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`/api/nexus/passkeys/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.ok) return (await r.json()) as T;
  const message = r.status === 400 ? t.passkeys.failed : r.status === 409 ? t.passkeys.notSetUp : t.signIn.failed(r.status);
  throw new ApiError(message, r.status);
}

/** Signs in with a passkey the user picks; returns the account, or undefined if they cancel. */
export async function signInWithPasskey(): Promise<Account | undefined> {
  try {
    const { publicKey } = await post<{ publicKey: PublicKeyCredentialRequestOptionsJSON }>("sign-in/options");
    const answer = await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(publicKey) });
    const res = await post<{ token: string; record: Account }>("sign-in", answer);
    token.set(res.token);
    return res.record;
  } catch (e) {
    const err = explain(e);
    if (err) throw err;
  }
}

/** Makes a passkey on this device or a security key; returns it, or undefined if the user cancels. */
export async function addPasskey(name: string, password: string) {
  const options = await unwrap(api.POST("/passkeys/options", { body: { password } }));
  let credential;
  try {
    const publicKey = PublicKeyCredential.parseCreationOptionsFromJSON(options.publicKey as PublicKeyCredentialCreationOptionsJSON);
    credential = await navigator.credentials.create({ publicKey });
  } catch (e) {
    const err = explain(e);
    if (err) throw err;
    return undefined;
  }
  return unwrap(api.POST("/passkeys", { body: { name, credential } }));
}
