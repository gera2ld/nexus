import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CopyField } from "@/components/CopyField";
import { Loading, PageHeader } from "@/components/Layout";
import { useMe } from "@/hooks/queries";
import { Plug } from "lucide-react";
import { Link } from "react-router";
import { t } from "@/i18n";

/** What to type into sync and WebDAV apps. */
export function Connect() {
  const me = useMe();
  if (!me.data) return <Loading error={me.error} />;
  const { id, server, email, mounts, calendars, contacts } = me.data;
  const sync = calendars && contacts ? t.connect.both : calendars ? t.calendars : contacts ? t.contacts : null;
  return (
    <>
      <PageHeader title={t.connectApps} icon={Plug} description={t.connect.description} />
      <div className="grid gap-4 md:grid-cols-2">
        {sync && (
          <Card>
            <CardHeader>
              <CardTitle>{sync}</CardTitle>
              <CardDescription>{t.connect.syncApps(calendars)}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <Row label={t.connect.server}>
                <CopyField value={server} label={t.connect.serverAddress} />
              </Row>
              <Row label={t.connect.userName}>
                <CopyField value={email} label={t.connect.userName} />
              </Row>
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle>{t.files}</CardTitle>
            <CardDescription>{t.connect.filesApps}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <Row label={t.connect.address}>
              <CopyField value={`${server}/dav/files/`} label={t.connect.filesAddress} />
            </Row>
            <Row label={t.mounts}>
              {mounts.length === 0 ? (
                <span className="text-muted-foreground">{t.connect.noMounts}</span>
              ) : (
                <ul className="flex flex-wrap gap-1.5">
                  {mounts.map((m) => (
                    <li key={m.name}>
                      <Badge variant="secondary" asChild>
                        <Link to={`/files/${id}/${encodeURIComponent(m.name)}/`}>
                          {m.name}
                          {m.readOnly && <span className="font-normal text-muted-foreground"> · {t.readOnlyTag}</span>}
                        </Link>
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Row>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_1fr] items-center gap-2">
      <span className="text-muted-foreground">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
