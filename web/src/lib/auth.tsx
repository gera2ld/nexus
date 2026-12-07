import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, refresh, setUnauthorizedHandler, signIn as pbSignIn, token, type Account } from "@/api/client";
import { signInWithPasskey } from "@/api/passkeys";

/**
 * Sets (or clears) the cookie that lets raw file links open in a new tab
 * (docs/WEB.md). Failures just mean raw links ask for a password, so
 * they're ignored.
 */
function syncSession(on: boolean) {
  // The token is read now: signing out clears it straight after.
  const headers = { Authorization: `Bearer ${token.get()}` };
  return (on ? api.POST("/session", { headers }) : api.DELETE("/session", { headers })).then(
    () => {},
    () => {},
  );
}

type Auth = {
  /** null while checking a stored token on load. */
  signedIn: boolean | null;
  /** The signed-in account, once known. */
  account: Account | null;
  signIn: (email: string, password: string) => Promise<void>;
  /** Resolves still signed out if the user cancels. */
  signInPasskey: () => Promise<void>;
  signOut: () => void;
  /** Replaces the account after a change to it, such as its name. */
  setAccount: (a: Account) => void;
};

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [signedIn, setSignedIn] = useState<boolean | null>(token.get() ? null : false);
  const [account, setAccount] = useState<Account | null>(null);

  const signOut = useCallback(() => {
    // Clearing the cookie needs the token, so it goes first; an expired
    // token can't clear it, but then the cookie no longer works either.
    if (token.get()) void syncSession(false);
    token.clear();
    qc.clear();
    setSignedIn(false);
  }, [qc]);

  const enter = useCallback((a: Account) => {
    void syncSession(true);
    setAccount(a);
    setSignedIn(true);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(signOut);
    // A stored token may have expired; refreshing checks it and extends it.
    if (token.get()) refresh().then(enter, signOut);
  }, [enter, signOut]);

  const signIn = useCallback(async (email: string, password: string) => enter(await pbSignIn(email, password)), [enter]);

  const signInPasskey = useCallback(async () => {
    const a = await signInWithPasskey();
    if (a) enter(a);
  }, [enter]);

  return <AuthContext.Provider value={{ signedIn, account, signIn, signInPasskey, signOut, setAccount }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const a = useContext(AuthContext);
  if (!a) throw new Error("useAuth outside AuthProvider");
  return a;
}
