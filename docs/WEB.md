# Nexus — Web app

The web app has a user dashboard, an admin dashboard and a file browser;
share links are designed (§5) but not built. Calendars and contacts are
still read and edited in client apps; the dashboard only manages them.

Product scope: [PRODUCT.md](PRODUCT.md) §3.5. Server:
[ARCHITECTURE.md](ARCHITECTURE.md).

## 1. Decisions

| Decision | Choice |
|---|---|
| Framework | React, React Router, shadcn/ui on Tailwind, TanStack Query, Vite |
| Shipping | The build is embedded in the Go binary, so Nexus stays one binary and one image |
| API | Huma generates `api/openapi.json` from the Go handlers; the app's types are generated from it, so a breaking server change fails the app's build |
| Files page | `/files/{uid}/…` mirrors the raw `/dav/files/{uid}/…`; the two never redirect to each other |
| Published folders | Share links at `/s/{token}/…` on the main domain, sandboxed without `allow-same-origin` (§5). No subdomains |
| Editor | Monaco for every text file, loaded only when a file is opened; markdown and HTML open rendered, with a toggle to the source |
| Deferred | Thumbnails, search, large-file and folder uploads, CSV/TSV tables (likely an embedded viewer from another project) |

## 2. Signing in

- Users sign in with their email and account password; admins sign in as
  PocketBase superusers at `/admin`. Each page load knows which from its
  URL. The account password still never works for DAV.
- The token lives in `sessionStorage` and goes as `Bearer` to `/api/*` and
  `/dav/files/*`. Browsers never send that header on their own, so it opens
  no CSRF hole.
- Raw links opened in a new tab carry no header, so after sign-in the app
  sets a session cookie that `/dav/files` accepts for `GET` and `HEAD` only
  (ARCHITECTURE §6).
- PocketBase can't revoke a single token; changing the account password
  invalidates all of them.

## 3. Dashboards

- **User:** an overview with the addresses to type into apps; App Passwords
  (create, edit, revoke; the secret is shown once); calendars and address
  books (create, rename, recolour, delete with confirmation). Calendars and
  contacts sit in the account menu, shown only while the admin has them on
  for the user.
- **Admin:** storage accounts and mounts. Account forms come from rclone's
  own option list, with sensitive options as write-only fields; "Browse"
  lists the account to test the connection and doubles as the mount's path
  picker. Users, logs and backups stay in the PocketBase admin UI.
- Saves go through the same record hooks as the PocketBase admin UI, so
  option checks, secret encryption and change-log cleanup live in one place.

## 4. Files

- A tree of mounts, folders and files on the left (with a filter over what's
  loaded), the folder or file on the right. Read-only mounts show no write
  actions.
- It talks WebDAV to `/dav/files` with the dashboard token, so every server
  check (read-only mounts, the top level, cross-mount moves) applies
  unchanged. Uploads are one `PUT` per file.
- **Text files open in Monaco**, with syntax highlighting but without its
  language services, whose workers would add several MB. Large or non-UTF-8
  files open read-only or not at all; Raw always works.
- **Saving** sends `If-Match` with the ETag from when the file was opened; a
  412 offers reload or overwrite.
- **Previews** (images, PDF, audio, video) use the browser's own viewers on
  the raw link.
- **Markdown and HTML** render at best effort in a sandboxed frame, and
  nothing is sanitized: scripts run, since they're often why a page was
  written, but with an opaque origin, so they can't read the app's storage
  and the `SameSite=Lax` raw-file cookie isn't sent. The cost: relative
  files that need a sign-in don't load in the preview. The preview shows
  unsaved edits.

## 5. Share links (designed, not built)

A share link gives anyone with the link read access to one file or folder,
optionally with an expiry and a password. A shared folder with an
`index.html` is a published website; its relative paths are its author's
job.

**Data:** a `shares` collection: owner and mount (both cascade on delete),
a path, a token, an optional expiry, an optional password hash (bcrypt: a
person types it, unlike App Passwords), whether a folder without
`index.html` lists its files, and a throttled last-access time.

- **Tokens** are 128-bit random and stored as they are, so the dashboard can
  show a link again. A leaked database leaks the links; the alternative was
  links shown only once.

**Serving `/s/{token}/…`** (`GET` and `HEAD`, no sign-in):

- Unknown, expired or revoked tokens are 404, not 403, so tokens can't be
  probed.
- The path is cleaned and must stay inside the shared folder.
- A folder redirects to its trailing-slash form so relative links resolve,
  then serves `index.html`, a listing or 404; a missing file serves the
  share's `404.html` if it has one.
- **Headers:** `Content-Security-Policy: sandbox allow-scripts allow-forms
  allow-popups allow-downloads`. Without `allow-same-origin` the page has an
  opaque origin: its scripts run but can't read the dashboard's storage,
  send the session cookie or use another share's password cookie. The cost:
  no `localStorage`, IndexedDB or cookies for published pages; if that's
  ever needed, shares move to a second hostname. Also
  `Referrer-Policy: no-referrer` (the token mustn't leak) and `nosniff`.
- **Passwords:** a form on Nexus's own page; success sets a cookie scoped to
  `/s/{token}/` holding an HMAC over the token and an expiry, keyed by a
  secret Nexus keeps. Changing the password invalidates old cookies. Failed
  attempts count towards the DAV sign-in limit.
- Share requests are logged with the share id, so the admin log shows who
  downloads what.

## 6. Open questions

| Question | Proposal |
|---|---|
| Upload size limit | None on the server; very large files wait for resumable uploads |
| Share links that accept uploads | Not now |
