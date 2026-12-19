// Package web serves the web app built from web/ (npm run build writes it
// to dist). Every app path (/, /login, /account/…, /admin and /files) gets
// index.html and React Router takes over, showing its own "Not found" for
// unknown pages; /ui/ serves the built assets.
package web

import (
	"bytes"
	"embed"
	"fmt"
	"html"
	"io/fs"
	"net/http"
	"net/url"
	"strings"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/router"
)

//go:embed all:dist
var dist embed.FS

// cspFor allows only the app's own scripts and calls. Tailwind, Radix and
// Monaco set inline styles, so styles may be inline; Monaco runs a worker.
// Previews load raw files from /dav/files (and blob: URLs) into img, video,
// audio and iframe elements; frames may also come from the table viewer.
// Account pictures come from Libravatar (docs/WEB.md).
func cspFor(frameOrigin string) string {
	return "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
		"img-src 'self' data: blob: https://seccdn.libravatar.org; media-src 'self' blob:; frame-src 'self' blob:" + frameOrigin +
		"; worker-src 'self' blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; " +
		"base-uri 'none'; form-action 'self'"
}

// TableViewerEnv names the embeddable table viewer that CSV and TSV
// previews frame (docs/WEB.md). Set it empty to turn the table view off.
const TableViewerEnv = "NEXUS_TABLE_VIEWER"

// DefaultTableViewer is used when TableViewerEnv isn't set.
const DefaultTableViewer = "https://hypertable.bananatree.dev/embed"

// site is the pages as served: the table viewer's address in a meta tag for
// the app, and its origin in the CSP.
type site struct {
	index, viewer []byte
	csp           string
}

var current = build(DefaultTableViewer)

// SetTableViewer sets the table viewer's address; empty turns it off. It
// must be an https address, or http on a loopback host.
func SetTableViewer(addr string) error {
	if addr != "" {
		u, err := url.Parse(addr)
		loopback := u != nil && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1" || u.Hostname() == "::1")
		if err != nil || u.Host == "" || (u.Scheme != "https" && !(u.Scheme == "http" && loopback)) {
			return fmt.Errorf("web: %s must be an https address, got %q", TableViewerEnv, addr)
		}
	}
	current = build(addr)
	return nil
}

func build(addr string) site {
	origin := ""
	if u, err := url.Parse(addr); err == nil && addr != "" {
		origin = " " + u.Scheme + "://" + u.Host
	}
	// The app reads the address from this tag; an empty one means off.
	meta := []byte(`<meta name="nexus-table-viewer" content="` + html.EscapeString(addr) + `" />` + "\n  </head>")
	with := func(b []byte) []byte { return bytes.Replace(b, []byte("</head>"), meta, 1) }
	return site{index: with(page("index.html")), viewer: with(page("share.html")), csp: cspFor(origin)}
}

// PreviewCSP is the policy of the frame that markdown and HTML previews
// render in (docs/WEB.md): an opaque origin, so the page's scripts run but
// can't act as Nexus, and only Nexus's own pages may frame it.
const PreviewCSP = "sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads; " +
	"frame-ancestors 'self'"

// placeholder is served when the binary was built without the app.
const placeholder = `<!doctype html><meta charset="utf-8"><title>Nexus</title>
<p>This build of Nexus has no web app. Run <code>npm ci && npm run build</code> in <code>web/</code>, then build again.`

// page reads one of the app's pages from the build.
func page(name string) []byte {
	files, _ := fs.Sub(dist, "dist")
	b, err := fs.ReadFile(files, name)
	if err != nil {
		return []byte(placeholder)
	}
	return b
}

func pageHeaders(h http.Header) {
	h.Set("Content-Type", "text/html; charset=utf-8")
	h.Set("Cache-Control", "no-store")
	h.Set("Content-Security-Policy", current.csp)
	h.Set("X-Content-Type-Options", "nosniff")
}

// Viewer writes the page that shows a shared file (share.html), for share
// links opened with ?view, with what the share knows of the file (JSON,
// may be nil) for the page to read. The share sets the referrer policy.
func Viewer(w http.ResponseWriter, info []byte) {
	pageHeaders(w.Header())
	page := current.viewer
	if info != nil {
		// A data block, not a script: the CSP has nothing to allow. json.Marshal escapes < and >.
		tag := []byte(`<script type="application/json" id="nexus-file">` + string(info) + "</script>\n  </head>")
		page = bytes.Replace(page, []byte("</head>"), tag, 1)
	}
	_, _ = w.Write(page)
}

// Register mounts the app's pages and assets on r.
func Register(r *router.Router[*core.RequestEvent]) {
	files, _ := fs.Sub(dist, "dist")
	serve := func(status int) func(e *core.RequestEvent) error {
		return func(e *core.RequestEvent) error {
			h := e.Response.Header()
			pageHeaders(h)
			h.Set("Referrer-Policy", "same-origin")
			return e.HTML(status, string(current.index))
		}
	}
	page := serve(http.StatusOK)
	// The home page introduces Nexus. Only GET (and HEAD): other
	// methods on / stay 404, as DAV clients probing the root expect.
	r.GET("/{$}", page)
	r.GET("/login", page)
	r.GET("/account/{path...}", page)
	// /account itself isn't a page. Without this route Go's router would
	// redirect it to /account/; instead it gets the app's "Not found".
	r.GET("/account", serve(http.StatusNotFound))
	r.GET("/admin", page)
	r.GET("/admin/{path...}", page)
	r.GET("/files", page)
	r.GET("/files/{path...}", page)

	assets := http.StripPrefix("/ui/", http.FileServerFS(files))
	r.GET("/ui/{path...}", func(e *core.RequestEvent) error {
		p := e.Request.PathValue("path")
		if p == "" || p == "index.html" || p == "share.html" || strings.HasSuffix(p, "/") || strings.HasPrefix(p, ".") {
			return e.NotFoundError("", nil)
		}
		h := e.Response.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		if p == "preview.html" {
			h.Set("Content-Security-Policy", PreviewCSP)
		}
		if fi, err := fs.Stat(files, p); err == nil && !fi.IsDir() && strings.HasPrefix(p, "assets/") {
			// Vite puts a content hash in every asset name. Only files that
			// exist: a 404 must not be cached for a year.
			h.Set("Cache-Control", "public, max-age=31536000, immutable")
		} else {
			// The rest keep their names across builds (manifest.json,
			// favicon.svg). Without this a CDN in front keeps serving the
			// old copy after a deploy: Cloudflare caches .json, .svg and
			// .png by default.
			h.Set("Cache-Control", "no-cache")
		}
		assets.ServeHTTP(e.Response, e.Request)
		return nil
	})
}
