// Package web serves the web app built from web/ (npm run build writes it
// to dist). Every app path (/, /account/…, /admin and /files) gets
// index.html and React Router takes over, showing its own "Not found" for
// unknown pages; /ui/ serves the built assets.
package web

import (
	"embed"
	"io/fs"
	"net/http"
	"strings"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/router"
)

//go:embed all:dist
var dist embed.FS

// csp allows only the app's own scripts and calls. Tailwind, Radix and
// Monaco set inline styles, so styles may be inline; Monaco runs a
// worker. Previews load raw files from /dav/files (and
// blob: URLs) into img, video, audio and iframe elements.
const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
	"img-src 'self' data: blob:; media-src 'self' blob:; frame-src 'self' blob:; worker-src 'self' blob:; " +
	"font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"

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
	h.Set("Content-Security-Policy", csp)
	h.Set("X-Content-Type-Options", "nosniff")
}

// Viewer writes the page that shows a shared file (share.html), for share
// links opened with ?view. The share sets the referrer policy.
func Viewer(w http.ResponseWriter) {
	pageHeaders(w.Header())
	_, _ = w.Write(viewer)
}

var viewer = page("share.html")

// Register mounts the app's pages and assets on r.
func Register(r *router.Router[*core.RequestEvent]) {
	files, _ := fs.Sub(dist, "dist")
	index := page("index.html")
	serve := func(status int) func(e *core.RequestEvent) error {
		return func(e *core.RequestEvent) error {
			h := e.Response.Header()
			pageHeaders(h)
			h.Set("Referrer-Policy", "same-origin")
			return e.HTML(status, string(index))
		}
	}
	page := serve(http.StatusOK)
	// The home page is the user's overview. Only GET (and HEAD): other
	// methods on / stay 404, as DAV clients probing the root expect.
	r.GET("/{$}", page)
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
			h.Set("Cache-Control", "no-cache")
		}
		if strings.HasPrefix(p, "assets/") {
			// Vite puts a content hash in every asset name.
			h.Set("Cache-Control", "public, max-age=31536000, immutable")
		}
		assets.ServeHTTP(e.Response, e.Request)
		return nil
	})
}
