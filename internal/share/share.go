// Package share serves share links at /s/{token}/… (docs/WEB.md): read-only
// access to one file or folder of a user's mounts for anyone with the link,
// optionally behind a password and an expiry.
package share

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"html/template"
	"io"
	"mime"
	"net"
	"net/http"
	"net/url"
	"os"
	"path"
	"sort"
	"strconv"
	"strings"
	"time"

	"ganigeorgiev.com/pocketbase/pocketbase/apis"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/router"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/types"
	"golang.org/x/crypto/bcrypt"

	"nexus/internal/auth"
	"nexus/internal/files"
	"nexus/internal/schema"
	"nexus/internal/storage"
)

// Prefix is where share links live.
const Prefix = "/s/"

// PageCSP sandboxes every shared file (except PDF, which Chrome won't
// render sandboxed): without allow-same-origin a page's scripts run with an
// opaque origin, so they can't read the dashboard's storage or another
// link's files.
const PageCSP = "sandbox allow-scripts allow-forms allow-popups allow-downloads"

// ownCSP is for Nexus's own pages here: the password form and listings.
const ownCSP = "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"

// cookieName holds proof of a share's password; it is scoped to the share.
const cookieName = "nexus_share"

// CookieLife is how long a typed share password is remembered.
const CookieLife = 30 * 24 * time.Hour

// touchEvery throttles last_access writes.
const touchEvery = time.Hour

// NewToken returns a random 128-bit link token.
func NewToken() string {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		panic(err) // crypto/rand never fails on supported platforms
	}
	return base64.RawURLEncoding.EncodeToString(b)
}

// HashPassword returns the bcrypt hash stored for a share's password.
func HashPassword(pw string) (string, error) {
	h, err := bcrypt.GenerateFromPassword([]byte(pw), bcrypt.DefaultCost)
	return string(h), err
}

// Server serves share links.
type Server struct {
	app     core.App
	mounts  *storage.Manager
	limiter *auth.Limiter
	viewer  func(w http.ResponseWriter, info []byte) // the web app's viewer page, told about the file
	now     func() time.Time
}

// New returns a Server. Failed passwords count towards limiter, the DAV
// sign-in limiter. viewer writes the web app's file viewer page, with the
// file's ViewInfo as JSON (nil when the file can't be found).
func New(app core.App, mounts *storage.Manager, limiter *auth.Limiter, viewer func(w http.ResponseWriter, info []byte)) *Server {
	return &Server{app: app, mounts: mounts, limiter: limiter, viewer: viewer, now: time.Now}
}

// Register mounts /s/ on r.
func (s *Server) Register(r *router.Router[*core.RequestEvent]) {
	h := func(e *core.RequestEvent) error {
		s.serve(e)
		return nil
	}
	// A visitor's Authorization header is none of PocketBase's business, and
	// serve sets the CORS header itself.
	unbind := []string{apis.DefaultRejectUnknownTokenMiddlewareId, apis.DefaultCorsMiddlewareId}
	r.Any(Prefix+"{token}", h).Unbind(unbind...)
	r.Any(Prefix+"{token}/{path...}", h).Unbind(unbind...)
}

func (s *Server) serve(e *core.RequestEvent) {
	w, r := e.Response, e.Request
	h := w.Header()
	h.Set("Referrer-Policy", "no-referrer") // the token mustn't leak
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Cache-Control", "private, no-cache")
	if r.Method != http.MethodGet && r.Method != http.MethodHead && r.Method != http.MethodPost {
		h.Set("Allow", "GET, HEAD, POST")
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	token := r.PathValue("token")
	sh, err := s.app.FindFirstRecordByData(schema.Shares, "token", token)
	if err != nil || s.expired(sh) {
		// Unknown, expired and deleted links look the same.
		missing(w, r)
		return
	}
	// The admin's request log shows which link served what.
	e.Set(apis.RequestEventKeyLogMeta, auth.LogMeta{"share": sh.Id})
	base := Prefix + token + "/"

	if sh.GetString("password_hash") == "" {
		// A shared page's origin is opaque, so its module scripts, fonts
		// and fetches of its own files are cross-origin requests. A public
		// link has nothing to hide from any origin.
		h.Set("Access-Control-Allow-Origin", "*")
	} else if !s.unlocked(r, sh) {
		s.password(w, r, sh, base, e.RealIP())
		return
	}
	if r.Method == http.MethodPost {
		h.Set("Allow", "GET, HEAD")
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	s.touch(sh)

	mt, err := s.mount(r, sh)
	if err != nil {
		if errors.Is(err, storage.ErrNoMount) {
			missing(w, r)
		} else {
			s.app.Logger().Error("share: open mount", "share", sh.Id, "error", err)
			http.Error(w, textsFor(r).NoStorage, http.StatusBadGateway)
		}
		return
	}
	root := sh.GetString("path")
	rest := r.PathValue("path")

	if !sh.GetBool("dir") {
		// A file is served under its own name, so the address says what it is.
		name := path.Base(root)
		if rest != name {
			if rest == "" {
				http.Redirect(w, r, base+url.PathEscape(name)+query(r), http.StatusFound)
			} else {
				missing(w, r)
			}
			return
		}
		s.file(w, r, mt, root)
		return
	}

	if !strings.HasPrefix(r.URL.Path, base) { // /s/{token} without the slash
		http.Redirect(w, r, base+query(r), http.StatusMovedPermanently)
		return
	}
	// path.Clean on a rooted path can't climb above the shared folder.
	inner := path.Join(root, path.Clean("/"+rest))
	node, err := mt.VFS.Stat(inner)
	if err != nil {
		s.notFound(w, r, mt, root)
		return
	}
	if !node.IsDir() {
		s.file(w, r, mt, inner)
		return
	}
	if !strings.HasSuffix(r.URL.Path, "/") {
		// Relative links in the folder's pages resolve against the slash.
		http.Redirect(w, r, r.URL.EscapedPath()+"/"+query(r), http.StatusMovedPermanently)
		return
	}
	index := path.Join(inner, "index.html")
	if fi, err := mt.VFS.Stat(index); err == nil && !fi.IsDir() {
		s.raw(w, r, mt, index, http.StatusOK)
		return
	}
	if sh.GetBool("listing") {
		s.listing(w, r, mt, inner, rest)
		return
	}
	s.notFound(w, r, mt, root)
}

func (s *Server) expired(sh *core.Record) bool {
	exp := sh.GetDateTime("expires")
	return !exp.IsZero() && !s.now().Before(exp.Time())
}

func (s *Server) mount(r *http.Request, sh *core.Record) (*storage.Mount, error) {
	rec, err := s.app.FindRecordById(schema.Mounts, sh.GetString("mount"))
	if err != nil {
		return nil, storage.ErrNoMount
	}
	return s.mounts.Get(r.Context(), sh.GetString("owner"), rec.GetString("name"))
}

// touch records the last access, at most once per touchEvery.
func (s *Server) touch(sh *core.Record) {
	if last := sh.GetDateTime("last_access"); !last.IsZero() && s.now().Sub(last.Time()) < touchEvery {
		return
	}
	dt, _ := types.ParseDateTime(s.now().UTC())
	sh.Set("last_access", dt)
	if err := s.app.SaveNoValidate(sh); err != nil {
		s.app.Logger().Warn("share: record access", "share", sh.Id, "error", err)
	}
}

// file serves a shared file: the web app's viewer with ?view, else the file.
func (s *Server) file(w http.ResponseWriter, r *http.Request, mt *storage.Mount, inner string) {
	if r.URL.Query().Has("view") && s.viewer != nil {
		s.viewer(w, viewInfo(r, mt, inner))
		return
	}
	s.raw(w, r, mt, inner, http.StatusOK)
}

// ViewInfo is what the viewer page is told about its file, so it needn't
// read headers that a compressing proxy may drop (Content-Length).
type ViewInfo struct {
	Type     string    `json:"type"`
	Size     int64     `json:"size"`
	Modified time.Time `json:"modified"`
}

func viewInfo(r *http.Request, mt *storage.Mount, inner string) []byte {
	node, err := mt.VFS.Stat(inner)
	if err != nil || node.IsDir() {
		return nil
	}
	fi := files.Info(node)
	b, err := json.Marshal(ViewInfo{Type: files.ContentType(r.Context(), fi), Size: fi.Size(), Modified: fi.ModTime().UTC()})
	if err != nil {
		return nil
	}
	return b
}

// raw serves a file's bytes, sandboxed. status other than 200 is for the
// share's 404.html and skips conditional and range handling.
func (s *Server) raw(w http.ResponseWriter, r *http.Request, mt *storage.Mount, inner string, status int) {
	node, err := mt.VFS.Stat(inner)
	if err != nil || node.IsDir() {
		missing(w, r)
		return
	}
	fi := files.Info(node)
	ctx := r.Context()
	ct := files.ContentType(ctx, fi)
	h := w.Header()
	h.Set("Content-Type", ct)
	if mt, _, _ := mime.ParseMediaType(ct); mt != "application/pdf" {
		h.Set("Content-Security-Policy", PageCSP)
	}
	f, err := mt.VFS.OpenFile(inner, os.O_RDONLY, 0)
	if err != nil {
		s.app.Logger().Error("share: open file", "error", err)
		http.Error(w, textsFor(r).NoFile, http.StatusBadGateway)
		return
	}
	defer f.Close()
	if status != http.StatusOK {
		h.Set("Content-Length", strconv.FormatInt(fi.Size(), 10))
		w.WriteHeader(status)
		if r.Method != http.MethodHead {
			_, _ = io.Copy(w, f)
		}
		return
	}
	h.Set("ETag", files.ETag(ctx, fi))
	http.ServeContent(w, r, "", fi.ModTime(), f)
}

// notFound serves the share's own 404.html if it has one.
func (s *Server) notFound(w http.ResponseWriter, r *http.Request, mt *storage.Mount, root string) {
	p := path.Join(root, "404.html")
	if fi, err := mt.VFS.Stat(p); err == nil && !fi.IsDir() {
		s.raw(w, r, mt, p, http.StatusNotFound)
		return
	}
	missing(w, r)
}

// missing is a plain 404, the same for every reason.
func missing(w http.ResponseWriter, r *http.Request) {
	http.Error(w, textsFor(r).Missing, http.StatusNotFound)
}

func query(r *http.Request) string {
	if r.URL.RawQuery == "" {
		return ""
	}
	return "?" + r.URL.RawQuery
}

// ---- passwords ----

// unlocked reports whether r carries this share's password cookie.
func (s *Server) unlocked(r *http.Request, sh *core.Record) bool {
	c, err := r.Cookie(cookieName)
	if err != nil {
		return false
	}
	exp, mac, ok := strings.Cut(c.Value, ".")
	if !ok {
		return false
	}
	n, err := strconv.ParseInt(exp, 10, 64)
	if err != nil || s.now().Unix() >= n {
		return false
	}
	return hmac.Equal([]byte(mac), []byte(cookieMAC(sh, exp)))
}

// cookieMAC is keyed by the password's hash, so a new password (or a new
// link) invalidates every cookie for the old one.
func cookieMAC(sh *core.Record, exp string) string {
	m := hmac.New(sha256.New, []byte(sh.GetString("password_hash")))
	m.Write([]byte(sh.GetString("token") + "\x00" + exp))
	return hex.EncodeToString(m.Sum(nil))
}

func (s *Server) password(w http.ResponseWriter, r *http.Request, sh *core.Record, base, ip string) {
	if r.Method != http.MethodPost {
		s.form(w, r, http.StatusUnauthorized, "")
		return
	}
	if s.limiter.Blocked(ip) {
		w.Header().Set("Retry-After", "300")
		s.form(w, r, http.StatusTooManyRequests, textsFor(r).TooMany)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	pw := r.PostFormValue("password")
	if bcrypt.CompareHashAndPassword([]byte(sh.GetString("password_hash")), []byte(pw)) != nil {
		s.limiter.Fail(ip)
		s.form(w, r, http.StatusUnauthorized, textsFor(r).Wrong)
		return
	}
	until := s.now().Add(CookieLife)
	if exp := sh.GetDateTime("expires"); !exp.IsZero() && exp.Time().Before(until) {
		until = exp.Time()
	}
	exp := strconv.FormatInt(until.Unix(), 10)
	ck := &http.Cookie{
		Name: cookieName, Value: exp + "." + cookieMAC(sh, exp), Path: base,
		Expires: until, HttpOnly: true, SameSite: http.SameSiteLaxMode,
	}
	if trustworthy(r) {
		// A shared page's own images and scripts are requested from its
		// opaque origin, which is cross-site to every cookie: only None
		// lets them through. The cookie opens nothing but this link.
		ck.Secure, ck.SameSite = true, http.SameSiteNoneMode
	}
	http.SetCookie(w, ck)
	http.Redirect(w, r, r.URL.RequestURI(), http.StatusSeeOther)
}

// trustworthy reports whether the browser will keep a Secure cookie from r:
// HTTPS, or a loopback address.
func trustworthy(r *http.Request) bool {
	if r.TLS != nil || strings.EqualFold(r.Header.Get("X-Forwarded-Proto"), "https") {
		return true
	}
	host, _, err := net.SplitHostPort(r.Host)
	if err != nil {
		host = r.Host
	}
	if host == "localhost" {
		return true
	}
	ip := net.ParseIP(strings.Trim(host, "[]"))
	return ip != nil && ip.IsLoopback()
}

// ---- Nexus's own pages ----

var pages = template.Must(template.New("").Parse(`
{{define "head"}}<!doctype html><html lang="{{.T.Tag}}"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>{{.Title}}</title>
<style>
:root { color-scheme: light dark; font: 15px/1.5 system-ui, sans-serif; }
body { margin: 0 auto; max-width: 48rem; padding: 2rem 1.25rem; }
a { color: inherit; }
table { width: 100%; border-collapse: collapse; }
td { padding: .35rem .5rem; border-bottom: 1px solid color-mix(in srgb, currentColor 12%, transparent); }
td.n { text-align: right; white-space: nowrap; opacity: .7; font-variant-numeric: tabular-nums; }
form { display: grid; gap: .75rem; max-width: 20rem; margin: 15vh auto 0; }
input, button { font: inherit; padding: .45rem .6rem; border-radius: 6px; border: 1px solid color-mix(in srgb, currentColor 25%, transparent); }
button { cursor: pointer; }
.err { color: #d33; }
</style>{{end}}

{{define "password"}}{{template "head" .}}
<form method="post">
<h1 style="margin:0;font-size:1.25rem">{{.T.Heading}}</h1>
{{if .Error}}<p class="err" role="alert" style="margin:0">{{.Error}}</p>{{end}}
<input type="password" name="password" aria-label="{{.T.Password}}" autocomplete="current-password" required autofocus>
<button>{{.T.Open}}</button>
</form>{{end}}

{{define "listing"}}{{template "head" .}}
<h1 style="font-size:1.25rem;overflow-wrap:anywhere">{{.Title}}</h1>
<table>
{{if .Up}}<tr><td colspan="3"><a href="../">../</a></td></tr>{{end}}
{{range .Entries}}<tr>
<td><a href="{{.Href}}">{{.Name}}</a></td>
<td class="n">{{.Size}}</td>
<td class="n">{{.Modified}}</td>
</tr>{{else}}<tr><td>{{.T.Empty}}</td></tr>{{end}}
</table>{{end}}
`))

func (s *Server) form(w http.ResponseWriter, r *http.Request, status int, msg string) {
	h := w.Header()
	h.Set("Content-Type", "text/html; charset=utf-8")
	h.Set("Content-Security-Policy", ownCSP)
	w.WriteHeader(status)
	if r.Method != http.MethodHead {
		t := textsFor(r)
		_ = pages.ExecuteTemplate(w, "password", struct {
			T            texts
			Title, Error string
		}{t, t.Needed, msg})
	}
}

type entry struct{ Name, Href, Size, Modified string }

func (s *Server) listing(w http.ResponseWriter, r *http.Request, mt *storage.Mount, inner, rest string) {
	dir, err := mt.VFS.ReadDir(inner)
	if err != nil {
		http.Error(w, textsFor(r).NoFolder, http.StatusBadGateway)
		return
	}
	sort.Slice(dir, func(i, j int) bool {
		if dir[i].IsDir() != dir[j].IsDir() {
			return dir[i].IsDir()
		}
		return strings.ToLower(dir[i].Name()) < strings.ToLower(dir[j].Name())
	})
	data := struct {
		T       texts
		Title   string
		Up      bool
		Entries []entry
	}{T: textsFor(r), Title: path.Base(path.Join("/", mt.Name, inner)) + "/", Up: strings.Trim(rest, "/") != ""}
	for _, fi := range dir {
		e := entry{Name: fi.Name(), Href: url.PathEscape(fi.Name()), Modified: fi.ModTime().UTC().Format("2006-01-02 15:04")}
		if fi.IsDir() {
			e.Name += "/"
			e.Href += "/"
		} else {
			e.Href += "?view" // the viewer, which links the file itself
			e.Size = size(fi.Size())
		}
		data.Entries = append(data.Entries, e)
	}
	h := w.Header()
	h.Set("Content-Type", "text/html; charset=utf-8")
	h.Set("Content-Security-Policy", ownCSP)
	if r.Method != http.MethodHead {
		_ = pages.ExecuteTemplate(w, "listing", data)
	}
}

func size(n int64) string {
	const unit = 1024
	if n < unit {
		return strconv.FormatInt(n, 10) + " B"
	}
	f, i := float64(n)/unit, 0
	for f >= unit && i < 3 {
		f /= unit
		i++
	}
	return strconv.FormatFloat(f, 'f', 1, 64) + " " + "KMGT"[i:i+1] + "B"
}
