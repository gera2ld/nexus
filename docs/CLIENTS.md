# Client compatibility

What each client does that matters, and how to check a new one.

| Client | Used for | Status |
|---|---|---|
| Thunderbird | Calendars, contacts | Works |
| rclone | Files | Works |
| macOS Finder | Files | Works |
| DAVx⁵ | Android calendars and contacts | Not checked yet |
| Windows Explorer | Files | Not checked yet |

## Thunderbird

Set up with only the server address, the email and an App Password: New
Calendar → On the Network, and New Address Book → CardDAV.

- **Discovery:** it first probes `/` with `HEAD`, `GET`, `PROPFIND` and `PUT`
  (harmless 200s and 404s), then follows `/.well-known/caldav` or
  `/.well-known/carddav` to `/dav/`. Each new connection starts with one
  unauthenticated request (401, `signin: none` in the log).

## rclone

Use the `webdav` remote with vendor `other`. It sends MOVE between mounts
and treats any error as final, and reads 405 on MKCOL as "already exists";
Nexus is built around both (ARCHITECTURE §7).

## macOS Finder

Finder's Connect to Server mounts read-write only if the server supports
LOCK. A read-only mount and the top level show "Operation not permitted".

- `touch` doesn't change modification times: properties are accepted but
  not stored.
- Finder tags and other extended attributes become `._name` files next to
  the file, as on any non-Apple WebDAV server.

## Known limits

- **Creating collections** (MKCALENDAR, extended MKCOL) is covered by tests
  but no real client has done it yet. A calendar for journals alone is
  refused.
- **Deleting collections** from a client is refused; the user dashboard does
  it.
- **S3** and **WebDAV storage** haven't been checked against a real bucket
  or `rclone serve webdav`; the admin dashboard's Browse button is the
  quickest check after adding one.

## Checking a client

1. Set it up with the server address (`https://dav.example.com/`), the
   email and an App Password. For files, use the address the dashboard
   shows.
2. Create, edit and delete something on each side, and sync.
3. Admin UI → Logs, filtered by `data.meta.user` or `data.meta.appPassword`,
   shows every request the client made and how sign-in went.

For DAVx⁵: Add account → "Login with URL and user name".

`scripts/probe.sh` runs the same checks with curl, without a client; see
the comment at its top.
