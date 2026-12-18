# Nexus

A small self-hosted server for your calendars, contacts and files. One Go
binary serves CalDAV, CardDAV and WebDAV, with one sign-in for all of
them.

- **Calendars and tasks** (CalDAV) for Thunderbird, DAVx⁵ and other apps.
- **Contacts** (CardDAV).
- **Files** (WebDAV) for Finder, rclone and other WebDAV clients, stored on
  local disk, S3 or another WebDAV server. Each user sees the folders the admin gives them.
- **App Passwords:** each device gets its own password, limited to
  calendars, contacts or files, and revocable at any time. Users manage
  them on their dashboard.
- **Files page** at `/files`: browse, upload, rename, move, copy and delete,
  previews, and a code editor for text files.
- **Admin pages** on the same dashboard, for admins only: storage accounts
  (local disk, S3, WebDAV) and mounts; users, logs and backups in [PocketBase](https://pocketbase.io)'s
  admin UI.

## Get started

1. Run the Docker image `ghcr.io/gera2ld/nexus` behind your reverse proxy:
   [docs/DEPLOY.md](docs/DEPLOY.md) covers the image, the encryption key,
   Caddy, backups and logs.
2. In the admin UI at `https://dav.example.com/_/`, create a user. There is
   no public sign-up. Tick `is_admin` on your own.
3. For files, sign in as that user, then add storage and mounts at
   `https://dav.example.com/admin`.
4. The user signs in at `https://dav.example.com/login` and creates an
   App Password for each device.

## Connect your apps

**Calendars and contacts:** add a CalDAV or CardDAV account with the server
address `https://dav.example.com/`, your email and an App Password. The app
finds your calendars and address books by itself.

- Thunderbird: New Calendar → On the Network; New Address Book → CardDAV.
- DAVx⁵: Add account → Login with URL and user name.

**Files:** connect to the address shown on your dashboard,
`https://dav.example.com/dav/files/<your id>/`, with an App Password that has
Files access.

- macOS: Finder → Go → Connect to Server.
- rclone: a `webdav` remote with vendor `other`.

See [docs/CLIENTS.md](docs/CLIENTS.md) for what has been checked with each
app.

## Limits

- Apps can create calendars and address books, but not delete them;
  deleting one (and everything in it) is done in the user dashboard.
- File modification times set by apps aren't stored.

## Development

- [Development setup](docs/DEVELOPMENT.md)
- [Product design](docs/PRODUCT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Web app design](docs/WEB.md)
- [Vendored DAV library notes](internal/dav/UPSTREAM.md)
