// Package auth authenticates DAV requests with App Passwords
// (docs/ARCHITECTURE.md).
//
// A DAV client signs in over HTTP Basic with the account email and an App
// Password. The account's own password is never accepted here. Each App
// Password carries scopes; the request path decides which scope is needed.
package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base32"
	"encoding/hex"
	"net/http"
	"slices"
	"strings"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/types"

	"nexus/internal/principal"
	"nexus/internal/schema"
)

// Scopes an App Password can carry.
const (
	ScopeCal   = "cal"
	ScopeCard  = "card"
	ScopeFiles = "files"
)

var AllScopes = []string{ScopeCal, ScopeCard, ScopeFiles}

// lastUsedEvery throttles last_used_at writes.
const lastUsedEvery = time.Minute

var secretEncoding = base32.NewEncoding("abcdefghijklmnopqrstuvwxyz234567").WithPadding(base32.NoPadding)

// NewSecret returns a random 128-bit App Password, formatted for typing:
// 26 base32 characters in dash-separated groups of four or five.
func NewSecret() string {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		panic(err) // crypto/rand never fails on supported platforms
	}
	s := secretEncoding.EncodeToString(b) // 26 chars
	groups := []string{s[0:4], s[4:8], s[8:12], s[12:16], s[16:21], s[21:26]}
	return strings.Join(groups, "-")
}

// HashSecret normalises a typed App Password (case, dashes and spaces are
// ignored) and returns the hex SHA-256 stored in app_passwords.secret_hash.
// A fast hash is enough: the secret is 128 random bits.
func HashSecret(secret string) string {
	norm := strings.Map(func(r rune) rune {
		switch {
		case r == '-' || r == ' ':
			return -1
		case r >= 'A' && r <= 'Z':
			return r + ('a' - 'A')
		}
		return r
	}, secret)
	sum := sha256.Sum256([]byte(norm))
	return hex.EncodeToString(sum[:])
}

// FilesPrefix is where the WebDAV file spaces live: /dav/files/{uid}/….
const FilesPrefix = "/dav/files"

// IsFilesPath reports whether p is /dav/files or below it.
func IsFilesPath(p string) bool {
	rest, ok := strings.CutPrefix(p, FilesPrefix)
	return ok && (rest == "" || rest[0] == '/')
}

// RequiredScopes returns the scopes that grant access to a /dav path; any
// one of them suffices.
func RequiredScopes(p string) []string {
	switch {
	case IsFilesPath(p):
		return []string{ScopeFiles}
	case strings.HasPrefix(p, "/dav/"):
		segs := strings.Split(strings.Trim(p, "/"), "/") // dav, uid, seg, ...
		if len(segs) >= 3 {
			switch segs[2] {
			case "calendars":
				return []string{ScopeCal}
			case "contacts":
				return []string{ScopeCard}
			}
		}
		// /dav/ and /dav/{uid}/: discovery, needed by either protocol.
		return []string{ScopeCal, ScopeCard}
	}
	return nil
}

type ipKey struct{}

// WithClientIP records the client address used for rate limiting.
func WithClientIP(ctx context.Context, ip string) context.Context {
	return context.WithValue(ctx, ipKey{}, ip)
}

func clientIP(r *http.Request) string {
	if ip, ok := r.Context().Value(ipKey{}).(string); ok && ip != "" {
		return ip
	}
	return r.RemoteAddr
}

// AppPassword is the DAV authentication middleware.
type AppPassword struct {
	app     core.App
	limiter *Limiter
	now     func() time.Time
}

func NewAppPassword(app core.App, limiter *Limiter) *AppPassword {
	return &AppPassword{app: app, limiter: limiter, now: time.Now}
}

// Wrap authenticates and authorises each request before calling next.
func (a *AppPassword) Wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx := r.Context()
		ip := clientIP(r)
		if a.limiter.Blocked(ip) {
			setMeta(ctx, "signin", SignInBlocked)
			w.Header().Set("Retry-After", "300")
			http.Error(w, "too many failed sign-ins", http.StatusTooManyRequests)
			return
		}

		if IsFilesPath(r.URL.Path) {
			if user, via, tried := a.dashboardUser(r); user != nil {
				setMeta(ctx, "user", user.Email())
				setMeta(ctx, "signin", SignInOK)
				setMeta(ctx, "via", via)
				next.ServeHTTP(w, r.WithContext(principal.With(ctx, user.Id)))
				return
			} else if tried {
				// An expired or bad dashboard token. No Basic challenge:
				// it would make the browser ask for a password.
				setMeta(ctx, "signin", SignInFailed)
				setMeta(ctx, "via", via)
				w.Header().Set("WWW-Authenticate", `Bearer realm="nexus"`)
				http.Error(w, "unauthorized: sign in again", http.StatusUnauthorized)
				return
			}
		}

		email, secret, ok := r.BasicAuth()
		if !ok {
			setMeta(ctx, "signin", SignInNone)
			if embedded(r) {
				// A page's image, stylesheet, script or fetch: a Basic
				// challenge would open a password prompt for it, and a
				// stylesheet waiting on one holds up the page's scripts.
				http.Error(w, "unauthorized", http.StatusUnauthorized)
				return
			}
			Challenge(w)
			return
		}
		user, pw := a.check(email, secret)
		if pw == nil {
			setMeta(ctx, "signin", SignInFailed)
			setMeta(ctx, "user", email) // as typed, to spot typos
			a.limiter.Fail(ip)
			Challenge(w)
			return
		}
		setMeta(ctx, "user", user.Email())
		setMeta(ctx, "appPassword", pw.GetString("label"))
		setMeta(ctx, "appPasswordId", pw.Id)

		if !hasAnyScope(pw.GetStringSlice("scopes"), RequiredScopes(r.URL.Path)) {
			setMeta(ctx, "signin", SignInScope)
			http.Error(w, "this App Password is not allowed to access "+r.URL.Path, http.StatusForbidden)
			return
		}
		off := OffScopes(user)
		if want := RequiredScopes(r.URL.Path); !hasAnyScope(withoutScopes(pw.GetStringSlice("scopes"), off), want) {
			setMeta(ctx, "signin", SignInOff)
			http.Error(w, ServiceOffMessage(want...), http.StatusForbidden)
			return
		}
		paths := pw.GetStringSlice("paths")
		if !RequestAllowed(r, user.Id, paths) {
			setMeta(ctx, "signin", SignInPath)
			http.Error(w, "this App Password is not allowed to access "+r.URL.Path, http.StatusForbidden)
			return
		}

		setMeta(ctx, "signin", SignInOK)
		a.touch(pw)
		ctx = WithOffScopes(WithAllowedPaths(ctx, paths), off)
		next.ServeHTTP(w, r.WithContext(principal.With(ctx, user.Id)))
	})
}

// SessionCookie carries the dashboard token for raw-file links opened in
// a new tab, which send no Authorization header (docs/WEB.md).
const SessionCookie = "nexus_session"

// dashboardUser accepts the web app's PocketBase user token on /dav/files: as
// a Bearer header for any method, or as the session cookie for GET and HEAD
// only, so a link on another site can't make the browser write. tried is
// true when a Bearer header was sent but isn't valid; a bad cookie is
// ignored and the request falls back to Basic auth. A dashboard token has
// full access to the user's own files, like an App Password with the files
// scope and no path limit.
func (a *AppPassword) dashboardUser(r *http.Request) (user *core.Record, via string, tried bool) {
	if h := r.Header.Get("Authorization"); len(h) > 7 && strings.EqualFold(h[:7], "bearer ") {
		user = a.tokenUser(strings.TrimSpace(h[7:]))
		return user, "token", user == nil
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		return nil, "", false
	}
	if c, err := r.Cookie(SessionCookie); err == nil && c.Value != "" {
		if user = a.tokenUser(c.Value); user != nil {
			return user, "cookie", false
		}
	}
	return nil, "", false
}

func (a *AppPassword) tokenUser(token string) *core.Record {
	rec, err := a.app.FindAuthRecordByToken(token, core.TokenTypeAuth)
	if err != nil || rec.Collection().Name != schema.Users {
		return nil
	}
	return rec
}

// check returns the user and App Password record for valid credentials.
func (a *AppPassword) check(email, secret string) (*core.Record, *core.Record) {
	if email == "" || secret == "" {
		return nil, nil
	}
	user, err := a.app.FindAuthRecordByEmail(schema.Users, email)
	if err != nil {
		return nil, nil
	}
	pw, err := a.app.FindFirstRecordByFilter(schema.AppPasswords,
		"secret_hash = {:h} && user = {:u} && revoked_at = ''",
		dbx.Params{"h": HashSecret(secret), "u": user.Id})
	if err != nil {
		return nil, nil
	}
	return user, pw
}

// touch updates last_used_at at most once per lastUsedEvery.
func (a *AppPassword) touch(pw *core.Record) {
	now := a.now().UTC()
	if last := pw.GetDateTime("last_used_at"); !last.IsZero() && now.Sub(last.Time()) < lastUsedEvery {
		return
	}
	dt, _ := types.ParseDateTime(now)
	pw.Set("last_used_at", dt)
	if err := a.app.Save(pw); err != nil {
		a.app.Logger().Warn("auth: update last_used_at", "error", err)
	}
}

func withoutScopes(have, drop []string) []string {
	var out []string
	for _, h := range have {
		if !slices.Contains(drop, h) {
			out = append(out, h)
		}
	}
	return out
}

func hasAnyScope(have, want []string) bool {
	for _, w := range want {
		for _, h := range have {
			if h == w {
				return true
			}
		}
	}
	return false
}

// embedded reports whether a browser sent r for something inside a page
// rather than for a page itself. DAV clients send no Sec-Fetch-Dest.
func embedded(r *http.Request) bool {
	d := r.Header.Get("Sec-Fetch-Dest")
	return d != "" && d != "document"
}

// Challenge writes a 401 asking for Basic credentials.
func Challenge(w http.ResponseWriter) {
	w.Header().Set("WWW-Authenticate", `Basic realm="nexus", charset="UTF-8"`)
	http.Error(w, "unauthorized: sign in with your email and an App Password", http.StatusUnauthorized)
}
