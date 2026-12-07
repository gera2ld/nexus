import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { saveName } from "@/api/client";
import { AccountAvatar, PageHeader, SectionHeader } from "@/components/Layout";
import { LanguageMenu } from "@/components/LanguageMenu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { AppPasswords } from "@/pages/AppPasswords";
import { Passkeys } from "@/pages/Passkeys";

/** The user's settings, opened from the account menu. */
export function Settings() {
  return (
    <>
      <PageHeader title={t.settings} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10">
        <section>
          <Profile />
        </section>
        <section>
          <SectionHeader title={t.language} />
          <LanguageMenu variant="outline" />
        </section>
        <section>
          <Passkeys />
        </section>
        <section>
          <AppPasswords />
        </section>
      </div>
    </>
  );
}

/** The display name, and where the picture comes from. */
function Profile() {
  const { account, setAccount } = useAuth();
  const [name, setName] = useState(account?.name ?? "");
  const [saving, setSaving] = useState(false);
  if (!account) return null;
  const changed = name.trim() !== (account.name ?? "");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const a = await saveName(account.id, name.trim());
      setAccount(a);
      setName(a.name ?? "");
      toast.success(t.profile.nameSaved);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <SectionHeader title={t.profile.title} />
      <div className="grid max-w-lg gap-6">
        <form onSubmit={submit} className="grid gap-2">
          <Label htmlFor="display-name">{t.profile.displayName}</Label>
          <div className="flex gap-2">
            <Input
              id="display-name"
              value={name}
              maxLength={255}
              placeholder={account.email}
              autoComplete="name"
              onChange={(e) => setName(e.target.value)}
            />
            <Button type="submit" disabled={!changed || saving}>
              {saving ? t.saving : t.save}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t.profile.displayNameHelp}</p>
        </form>
        <div className="flex items-center gap-4">
          <AccountAvatar account={account} className="size-14 text-base" />
          <p className="text-sm text-muted-foreground">
            {t.profile.picture(
              <a href="https://www.libravatar.org/" target="_blank" rel="noreferrer" className="underline hover:text-foreground">
                Libravatar
              </a>,
              account.email,
            )}
          </p>
        </div>
      </div>
    </>
  );
}
