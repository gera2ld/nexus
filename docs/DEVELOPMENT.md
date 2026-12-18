# Development

## Run from source

The Go binary embeds the web app, so build the web app first. Without it,
`/` shows a placeholder and everything else works.

```bash
(cd web && pnpm install && pnpm run build)
export NEXUS_ENC_KEY=$(openssl rand -base64 32)
go run ./cmd/nexus superuser upsert admin@example.com <password>
go run ./cmd/nexus serve
```

`NEXUS_ENC_KEY` encrypts storage account secrets. Keep the same key across
restarts, or the storage accounts you saved can't be read. The superuser
signs in to PocketBase's admin UI at `/_/`, where you create the users of
Nexus itself.

## Work on the web app

Run the Go server as above, then `pnpm run dev` in `web/`. The dev server
reloads on every change and proxies API, DAV and share requests to the Go
server. Set `NEXUS_URL` to use a Go server at another address.

## Before committing

`git config core.hooksPath .githooks`, once per clone, runs the web app's
checks on every commit that touches `web/`.

`scripts/probe.sh` checks a running server end to end; its header says how
to run it.
