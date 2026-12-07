# Nexus — Architecture

Product scope: [PRODUCT.md](PRODUCT.md). Web app: [WEB.md](WEB.md).

## 1. Overview

Nexus is a single Go binary. PocketBase is used as a library and supplies
users, authentication, the SQLite database and the admin UI. Nexus adds its
own HTTP handlers for the three DAV protocols:

```
                      ┌──────────────────────── nexus (one process) ───────────────────────┐
 Thunderbird ─┐       │                                                                     │
 DAVx⁵ ───────┼─HTTPS─┤  /_/ , /api/*            PocketBase admin UI + REST API             │
 Finder ──────┘       │  /.well-known/cal|carddav  → 301 /dav/                              │
                      │  /dav/*    ─┐ DAV auth middleware (Basic + App Password, scopes)    │
                      │             ├─► DAV router ─┬─ principal  (webdav.ServePrincipal)   │
                      │             │               ├─ calendars/ (internal/dav/caldav) ─┐  │
                      │             │               └─ contacts/  (internal/dav/carddav) ┤  │
                      │             │                                                    ▼  │
                      │             │                        DAV store ──► SQLite (PocketBase)
                      │             └─► /dav/files/: file handler (x/net/webdav) ─► Storage Manager
                      │                                                 └─► rclone vfs/fs.Fs ─► S3 / local / WebDAV
                      └─────────────────────────────────────────────────────────────────────┘
```

rclone runs **in-process**, as a library, not as a separate server.

## 2. Technology choices

| Area | Choice | Notes |
|---|---|---|
| Application framework | PocketBase, used as a Go library | Module path `ganigeorgiev.com/pocketbase/pocketbase`; the GitHub path is no longer updated |
| Database | SQLite via PocketBase | |
| CalDAV / CardDAV | `internal/dav`: a copy of `emersion/go-webdav` plus Nexus extensions | §9 |
| WebDAV files | `golang.org/x/net/webdav` | The same approach as `rclone serve webdav` |
| File storage | rclone Go API (`fs.Fs`, `vfs.VFS`) | |
| Calendar and contact data | Raw ICS / VCF text in SQLite, plus indexed fields | File contents never go in SQLite |
| Deployment | One Docker container | [DEPLOY.md](DEPLOY.md) |

## 3. DAV URLs

```
/.well-known/caldav, /.well-known/carddav 301 → /dav/
/dav/                                     current-user-principal discovery
/dav/{uid}/                               principal (advertises the home sets)
/dav/{uid}/calendars/{cal}/{name}.ics     calendar object
/dav/{uid}/contacts/{book}/{name}.vcf     address object
/dav/files/{uid}/{mount}/path/...         WebDAV files
```

- go-webdav works out what a path is from how deep it is under `/dav`, which
  fixes this shape.
- `{uid}` is the user's PocketBase record id, never the email, so changing
  an email doesn't break configured clients (and `@` gets percent-encoded
  inconsistently). Clients find these URLs through discovery.
- `{uid}` must equal the signed-in user; anything else is 403 before any
  backend code runs. Paths are cleaned and `..` is rejected.
- **Mounting on PocketBase:** `/dav` is a router group with a catch-all
  route, and must **unbind four PocketBase global middlewares**
  (`davUnbind` in `internal/nexus`):

  | Middleware | Why it must go |
  |---|---|
  | `pbRejectUnknownToken` | **Critical.** Rejects any `Authorization` it doesn't recognise, so every `Basic …` DAV request gets a 401 before our handler runs |
  | `pbCors` | Answers every OPTIONS as a browser preflight, hiding our `DAV:` header |
  | `pbBodyLimit` | Caps bodies, which breaks file uploads |
  | `pbLoadAuthToken` | Parses `Basic …` as a PocketBase token; wasted work |

## 4. Data model

**The schema is data, not migrations.** `internal/schema/collections.json`
is embedded and applied in full on every start:

- It is authoritative both ways: a declared field or collection is created
  or restored; an undeclared one is **deleted with its records**
  (PocketBase's system collections excepted).
- `users` is not a system collection, so the snapshot must declare it.
  Leaving it out would delete every account.
- **Never change the schema in the admin UI**; edits are overwritten on the
  next start. Change the snapshot and commit it.
- No project migrations; `migratecmd` is kept only for `down` and one-off
  data fixes, with automigrate off.

A default calendar and address book are created with each user.

## 5. Calendars and contacts: sync, ETags and writes

- **ETag:** a hash of the stored raw text.
- **Writes:** each calendar and address book has a counter, `sync_seq`, that
  only goes up. Every PUT or DELETE is one transaction that checks
  `If-Match` / `If-None-Match`, writes or deletes the object, bumps
  `sync_seq`, stamps the object with it and adds a `dav_changes` row.
- **Sync token** (`DAV:sync-token`, also `CS:getctag`) carries the counter.
  sync-collection returns everything newer than a token; deletions come
  back as 404 entries. A token older than the pruned change log gets
  `403 DAV:valid-sync-token`, and the client resyncs.
- **Date-range search** narrows by indexed start and end columns, then runs
  go-webdav's exact matcher, which handles recurrence. Recurring events get
  an open end so the prefilter never drops an occurrence.
- **Validation on PUT** (`internal/store`): one component type and UID per
  resource, a component the calendar accepts, unique UIDs (409), parseable
  dates (400, so one bad object can't break queries), a size cap (413).
- **Deleting a whole collection** from a client is refused; the user
  dashboard does it, and a hook removes its change log.

## 6. Authentication and authorization

- **DAV and file endpoints** use HTTP Basic: the account email plus an App
  Password. The account password never works there.
- **The web app on `/dav/files`** sends its PocketBase token as `Bearer`,
  with full access to the user's own files. A bad token gets a `Bearer`
  challenge, not `Basic`, so browsers don't prompt. For raw links in a new
  tab, `POST /api/nexus/session` sets the token as an `HttpOnly`,
  `SameSite=Lax` cookie scoped to `/dav/files/`, accepted for `GET` and
  `HEAD` only.
- **Email lookup is case-insensitive** (the unique index is `COLLATE
  NOCASE`), which also stops accounts that differ only in case.
- **App Password secrets** are 128 random bits, shown once as grouped
  base32; dashes, spaces and case are ignored. Only a SHA-256 is stored: the
  secret has high entropy, and bcrypt would add real cost to every request
  (DAVx⁵ makes dozens per sync).
- **Scopes:** `cal`, `card`, `files`, checked against the path before any
  handler runs. Discovery accepts either `cal` or `card`.
- **Per-user services:** calendars and contacts are off for a user until an
  admin turns them on. While off, the middleware then drops that scope from every App Password, and
  discovery leaves its home set out.
- **Path restriction:** a password may carry path prefixes (written without
  `/dav` and the user id). Inside a listed path anything goes; on a parent
  of one, only `OPTIONS` and shallow `PROPFIND`, with listings filtered to
  entries that lead to an allowed path. Prefixes stop at a collection:
  discovery on a collection would list objects the password may not read.
- **Revocation** takes effect on the next request; there is no credential
  cache.
- **Failed sign-ins** are rate-limited per client address, in memory. The
  address comes from `RealIP()`, so behind a proxy PocketBase's trusted-proxy
  setting must be set, or every client shares the proxy's address.
- **The dashboard API** (`internal/account`) takes a PocketBase user token
  only, and its `/admin` routes also need the user to be an admin.
  `app_passwords` stays superuser-only, so hashes never leave the
  server.

## 7. File storage

- **Handler** (`internal/files`): `x/net/webdav` per user, over a view whose
  top level is the user's mounts and below that each mount's rclone VFS.
  Locks are in memory and lost on restart, which clients tolerate.
- **What Nexus adds around `x/net/webdav`:**
  - The top level and the mounts themselves can't be written, and nothing
    in a read-only mount can (the read-only VFS refuses too).
  - **MOVE between mounts is COPY then DELETE.** Finder and rclone send
    MOVE across mounts and never fall back to copying; `x/net/webdav` can't
    rename across mounts. The source is locked meanwhile and deleted only if
    the copy succeeded. Not atomic.
  - MKCOL on an existing mount answers 405, which rclone reads as "exists".
  - `If-Match` / `If-None-Match` on PUT, DELETE and MOVE; PUT over a file
    answers 204.
  - PROPPATCH is accepted and not stored: Finder and Explorer treat a
    failure as an error.
  - Content types come from the backend or the extension, never by reading
    the file.
- **Raw files** get `nosniff`, `charset=utf-8` for text, and
  `Content-Security-Policy: sandbox` (except PDF, which Chrome won't render
  sandboxed), so HTML and SVG display without running scripts.
- **Changes made outside Nexus** show up once the VFS directory cache
  expires; until then `If-Match` can't catch them.
- **Backends compiled in:** `local`, `s3` and `webdav`, by blank import;
  `backend/all` would add a lot of size.
- **WebDAV storage** is meant for a folder on another machine served by
  `rclone serve webdav` over a private network. Use vendor `rclone`: it
  streams uploads and keeps modification times. No hashes, so ETags are
  modification time plus size.
- **Storage accounts** are admin-only. Plain options are visible;
  options rclone marks sensitive go in a write-only input that a hook
  encrypts with AES-256-GCM under `NEXUS_ENC_KEY`. Sensitive options are
  refused in the plain field, and `*_command` options are refused outright
  so storage settings can't run programs on the server.
- **Mounts** map (user, name) to an account and a root path in it. For S3 an
  empty root means every bucket the credentials can list.
- **Storage manager** (`internal/storage`) caches one VFS per mount, built
  with rclone's defaults for unset options but never from `RCLONE_*`
  environment variables or a config file. Saving or deleting a mount or
  account drops its cache entries.
- **ETags:** the backend's MD5 where stored (S3), else modification time
  plus size. On S3 `If-Match` and MOVE aren't atomic: last writer wins.

Client results: [CLIENTS.md](CLIENTS.md).

## 8. Security and operations

- **TLS** is required in production, usually from a reverse proxy.
- **Secrets at rest:** App Passwords as hashes, storage secrets encrypted
  (§7). PocketBase's own settings encryption doesn't cover our collections.
- **Logs:** PocketBase's request log has one entry per request. For `/dav`
  Nexus adds a `meta` object (the user, App Password label and how sign-in
  went, see `internal/auth/logmeta.go`) instead of writing a second line.
- **Backup:** PocketBase's backups hold every Nexus collection. Keep
  `NEXUS_ENC_KEY` with the backup but not in it: storage secrets can't be
  decrypted without it. File contents on mounts are not in the backup.

## 9. DAV library

- `emersion/go-webdav` is copied into `internal/dav` (MIT, license kept);
  [UPSTREAM.md](../internal/dav/UPSTREAM.md) lists every local change so it
  can be offered upstream.
- **Added by Nexus:** sync-collection, `getctag` and `sync-token`,
  `supported-report-set`, PROPPATCH, MKCALENDAR and extended MKCOL.
- **Why a copy, not a fork:** a fork means a second repo and a `replace`,
  and our changes touch go-webdav's `internal` package.
- **Why not our own:** weeks of client-quirk debugging upstream has already
  done; recurring-event matching alone is a big job.

## 10. Open questions

| Question | Proposal |
|---|---|
| Exact DAVx⁵ discovery and sign-in behaviour | Check in production ([CLIENTS.md](CLIENTS.md)) |
| S3 only, or any rclone backend? | Any backend underneath; forms for local, S3 and WebDAV only |
