import { KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { passkeysSupported } from "@/api/passkeys";
import { LanguageMenu } from "@/components/LanguageMenu";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/i18n";
import { useAuth } from "@/lib/auth";

export function SignIn() {
  const { signIn, signInPasskey } = useAuth();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void attempt(() => signIn(String(f.get("email")), String(f.get("password"))));
  }

  async function attempt(how: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await how();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">{t.signIn.title}</CardTitle>
          <CardDescription>{t.signIn.text}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="email">{t.signIn.email}</Label>
              <Input id="email" name="email" type="email" autoComplete="username" required autoFocus />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="password">{t.password}</Label>
              <Input id="password" name="password" type="password" autoComplete="current-password" required />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy}>
              {busy ? t.signIn.busy : t.signIn.submit}
            </Button>
            {passkeysSupported && (
              <Button type="button" variant="outline" disabled={busy} onClick={() => void attempt(signInPasskey)}>
                <KeyRound /> {t.passkeys.signIn}
              </Button>
            )}
          </form>
        </CardContent>
      </Card>
      <LanguageMenu />
    </main>
  );
}
