# Nexus — Web app

The web app has a dashboard (with extra pages for admins), a file browser
and share links (§5). Calendars and contacts are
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
| Editor | Monaco for every text file, loaded only when a file is opened; markdown and HTML open rendered, CSV and TSV as a table, with a toggle to the source |
| Languages | One typed text file per language, bundled, with no i18n library; English sets the shape, so a missing text fails the type check (§3) |
| Deferred | Thumbnails, search, large-file and folder uploads |

## 2. Signing in

- Everyone signs in with their email and account password, which still
  never works for DAV.
- Or with a passkey, once they've added one in Settings. Passkeys are an
  extra way in, never the only one: a lost device locks nobody out, and
  nobody needs recovery codes. Signing in with one ends in PocketBase's own
  auth response, so the token and all that follows are the same.
  - Adding one asks for the account password, so a stolen token can't
    become a lasting way in. Changing the password doesn't remove passkeys;
    after a break-in, check that list too.
  - They belong to the hostname in PocketBase's Application URL, not the
    request's `Host`, which clients choose. A new hostname means adding
    them again.
- Admins are users with `is_admin`, so one account does both jobs. Only a
  superuser can set it: the users update rule must refuse every field that
  grants something. PocketBase superusers sign in to its own admin UI only;
  their tokens don't work on the Nexus API.
- The token lives in `localStorage`, so one sign-in covers every tab and
  survives closing the window or the installed app; it ends with signing
  out or the token's expiry. It goes as `Bearer` to `/api/*` and
  `/dav/files/*`. Browsers never send that header on their own, so it opens
  no CSRF hole.
- Raw links opened in a new tab carry no header, so after sign-in the app
  sets a session cookie that `/dav/files` accepts for `GET` and `HEAD` only
  (ARCHITECTURE §6).
- PocketBase can't revoke a single token; changing the account password
  invalidates all of them.

## 3. Dashboard

- **Landing page:** `/` is public and looks the same signed in or out. It
  links to the dashboard.
- **User:** Files is the home page. The header has no tabs: it shows where
  you are (the folder path on Files, else the page's name), and every other
  page sits in the account menu: the addresses to type
  into apps (Connect apps); App Passwords (create, edit, revoke; the secret
  is shown once); share links; calendars and address books (create, rename,
  recolour, delete with confirmation), shown only while the admin has them
  on for the user.
- **Pictures:** Nexus stores none. The account menu, and the admin pages
  for every user they list, show the user's Libravatar picture (Libravatar
  also serves Gravatar's), found by a SHA-256 of the email that the browser
  computes, else their initials. The
  name is the only profile field users edit. Browsers hash only on secure
  pages, so plain-HTTP setups show initials; the CSP allows Libravatar's
  image host, and images go without a referrer.
- **Admin:** storage accounts and mounts, in their own group of the account
  menu. Other users see neither the menu items nor the pages. Account forms come from rclone's
  own option list, with sensitive options as write-only fields; "Browse"
  lists the account to test the connection and doubles as the mount's path
  picker. Users, logs and backups stay in the PocketBase admin UI.
- **Language:** the browser's preference, else English, unless one is
  chosen in the language menu. Addresses are the same in every language, so
  a link opens in its reader's. The choice is a cookie rather than
  `localStorage`, so the share pages the server writes follow it too.
  Changing it reloads the page, which lets texts be plain constants. To add
  a language, add it to `web/src/i18n/lang.ts` and `internal/share/lang.go`;
  the type check and a test name what's missing. API messages stay English
  for other clients, and the app translates the ones people meet. rclone's
  option help, Monaco and the table viewer keep their own language.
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
- The frame loads `preview.html`, which Nexus serves with that sandbox as
  its CSP, and the app posts it the document to write. A `srcdoc` frame
  would inherit the app's CSP, which blocks inline scripts.
- **CSV and TSV** open in HyperTable, an embeddable table viewer on its own
  origin. Nexus reads the file and posts it to the frame as a Blob, so the
  viewer needs no access to Nexus and no CORS. The frame keeps its own
  origin (its messages need one) and gets nothing of Nexus's; its origin
  is added to the app's `frame-src`. It takes files of any size, so files
  too large for the editor open as a table only, read as a Blob and never
  decoded. The address is a setting (DEPLOY.md), so a self-hosted copy can
  replace it.
- A browser's request for something inside a page (`Sec-Fetch-Dest` other
  than `document`) gets a 401 without a Basic challenge: the challenge
  would pop up a password prompt, and a stylesheet waiting on one holds up
  the page's scripts. DAV clients send no such header.

## 5. Share links

A share link gives anyone with the link read access to one file or folder,
optionally with an expiry and a password. A shared folder with an
`index.html` is a published website; its relative paths are its author's
job. Links are made from the Files page and listed in the account menu.
A link shares something inside a mount, never a whole mount.

**Data:** a `shares` collection: owner and mount (both cascade on delete),
a path, whether it was a folder, a token, an optional expiry, an optional
password hash (bcrypt: a person types it, unlike App Passwords), whether a
folder without `index.html` lists its files, and a throttled last-access
time. Deleting a link is how it's revoked.

- **Tokens** are 128-bit random and stored as they are, so the dashboard can
  show a link again. A leaked database leaks the links; the alternative was
  links shown only once.

**Two addresses for a file:** `/s/{token}/{name}` is the file itself, and
`?view` on it is Nexus's viewer (`share.html`, its own small bundle without
the dashboard), with the same previews as the Files page and a download
button. The dashboard hands out the viewer address for files. The query
keeps both under the share's cookie path. A folder's link is the site or
listing itself; a listing links files to their viewer.

**Serving `/s/{token}/…`** (no sign-in):

- Unknown, expired or deleted tokens are 404, not 403, so tokens can't be
  probed.
- The path is cleaned and must stay inside the shared folder. A file is
  served only under its own name; the bare token redirects there.
- A folder redirects to its trailing-slash form so relative links resolve,
  then serves `index.html`, a listing or 404; a missing file serves the
  share's `404.html` if it has one.
- **Headers:** `Content-Security-Policy: sandbox allow-scripts allow-forms
  allow-popups allow-downloads` on every file but PDF (Chrome won't render
  it sandboxed). Without `allow-same-origin` the page has an opaque origin:
  its scripts run but can't read the dashboard's storage or another link's
  files. The cost: no `localStorage`, IndexedDB or cookies for published
  pages; if that's ever needed, shares move to a second hostname. Also
  `Referrer-Policy: no-referrer` (the token mustn't leak) and `nosniff`.
- **CORS:** from an opaque origin, a page's module scripts, fonts and
  fetches of its own files are cross-origin, so public links send
  `Access-Control-Allow-Origin: *` (set by Nexus, not left to PocketBase's
  default). Password links don't: those requests carry no cookie anyway,
  so a protected site works only with classic scripts.
- **Passwords:** a form on Nexus's own page, posted to the same address;
  success sets a cookie scoped to `/s/{token}/` holding an expiry and an
  HMAC over the token and expiry, keyed by the password's hash, so a new
  password invalidates old cookies with no secret to manage. The cookie is
  `SameSite=None; Secure` where the browser allows it (HTTPS or loopback):
  a shared page's own images and scripts are requested from its opaque
  origin, which no other cookie setting reaches. It opens nothing but that
  link. Failed attempts count towards the DAV sign-in limit.
- Share requests are logged with the share id, so the admin log shows who
  downloads what.

## 6. Open questions

| Question | Proposal |
|---|---|
| Upload size limit | None on the server; very large files wait for resumable uploads |
| Share links that accept uploads | Not now |
