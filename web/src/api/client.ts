import createClient, { type Middleware } from "openapi-fetch";
import { t } from "@/i18n";
import { serverText } from "@/i18n/server";
import type { components, paths } from "./schema";

export type Me = components["schemas"]["Me"];
export type AppPassword = components["schemas"]["AppPassword"];
export type Collection = components["schemas"]["Collection"];
export type StorageAccount = components["schemas"]["StorageAccount"];
export type StorageType = StorageAccount["type"];
export type OptionInfo = components["schemas"]["OptionInfo"];
export type AdminMount = components["schemas"]["AdminMount"];
export type AdminUser = components["schemas"]["AdminUser"];
export type Listing = components["schemas"]["Listing"];
export type Share = components["schemas"]["Share"];
type Problem = components["schemas"]["ErrorModel"];

/**
 * Which PocketBase auth collection this page signs in to: /admin is for
 * superusers, everything else (/, /login, /account and /files) for users. The
 * two never share a token, and moving between them is a full page load.
 */
export const realm: "users" | "_superusers" = location.pathname.startsWith("/admin") ? "_superusers" : "users";

const TOKEN_KEY = `nexus.token.${realm}`;

// The PocketBase token lives in sessionStorage: one sign-in per tab, gone
// when the tab closes.
export const token = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (v: string) => sessionStorage.setItem(TOKEN_KEY, v),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

/** Called when the server says the token is no longer good. */
let unauthorized = () => {};
export function setUnauthorizedHandler(fn: () => void) {
  unauthorized = fn;
}
export const onUnauthorized = () => unauthorized();

const auth: Middleware = {
  onRequest({ request }) {
    const stored = token.get();
    if (stored) request.headers.set("Authorization", `Bearer ${stored}`);
    return request;
  },
  onResponse({ response }) {
    if (response.status === 401) onUnauthorized();
    return response;
  },
};

export const api = createClient<paths>({ baseUrl: "/api/nexus" });
api.use(auth);

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** The message to show for an RFC 9457 problem from the API. */
function problemMessage(p: Problem | undefined, status: number): string {
  if (!p) return t.requestFailed(status);
  // Huma's own validation names the field as a location like body.name.
  const details = (p.errors ?? [])
    .map((e) => (e.location ? `${e.location.replace(/^body\./, "")}: ${e.message}` : e.message))
    .filter(Boolean);
  if (details.length && p.detail === "validation failed") return details.join("; ");
  return [serverText(p.detail || p.title || ""), ...details].filter(Boolean).join(": ");
}

/** Returns the data of an openapi-fetch result, or throws its error. */
export async function unwrap<T>(call: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  const { data, error, response } = await call;
  if (!response.ok) throw new ApiError(problemMessage(error as Problem, response.status), response.status);
  return data as T;
}

// ---- PocketBase auth (not part of the Nexus API) ----

/** The signed-in PocketBase account; superusers have no name. */
export type Account = { id: string; collectionId: string; email: string; name?: string };

type AuthResponse = { token: string; record: Account };

/** Where pictures come from: Libravatar, which also looks up Gravatar (docs/WEB.md). */
export const LIBRAVATAR = "https://seccdn.libravatar.org";

/**
 * The account's picture on Libravatar, found by a SHA-256 of the email; it
 * answers 404 when there's none, and the initials show. Browsers hash only
 * on secure pages (HTTPS or localhost), so elsewhere it's undefined.
 */
export async function avatarURL(email: string): Promise<string | undefined> {
  if (!crypto.subtle) return undefined;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email.trim().toLowerCase()));
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  return `${LIBRAVATAR}/avatar/${hex}?s=128&d=404`;
}

/** Changes the signed-in user's display name; returns the account. */
export async function saveName(id: string, name: string): Promise<Account> {
  const r = await fetch(`/api/collections/users/records/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token.get()}` },
    body: JSON.stringify({ name }),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(body.message || t.profile.saveFailed(r.status), r.status);
  return body as Account;
}

async function pb(path: string, init: RequestInit): Promise<AuthResponse> {
  const r = await fetch(`/api/collections/${realm}/${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers },
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(body.message || t.signIn.failed(r.status), r.status);
  return body as AuthResponse;
}

/** Signs in; returns the account. */
export async function signIn(email: string, password: string): Promise<Account> {
  const res = await pb("auth-with-password", {
    method: "POST",
    body: JSON.stringify({ identity: email, password }),
  }).catch((e: ApiError) => {
    throw e.status === 400 ? new ApiError(t.signIn.wrong, 400) : e;
  });
  token.set(res.token);
  return res.record;
}

/** Swaps the stored token for a fresh one and returns the account; throws if it's no longer good. */
export async function refresh(): Promise<Account> {
  const stored = token.get();
  if (!stored) throw new ApiError(t.signIn.signedOut, 401);
  const res = await pb("auth-refresh", { method: "POST", headers: { Authorization: stored } });
  token.set(res.token);
  return res.record;
}
