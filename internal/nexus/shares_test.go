package nexus

import (
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"nexus/internal/account"
	"nexus/internal/schema"
	"nexus/internal/share"
)

func (f *filesEnv) newShare(body map[string]any) account.Share {
	f.t.Helper()
	r := f.do("POST", "/api/nexus/shares", body, bearer(f.userTok))
	if r.code != http.StatusCreated {
		f.t.Fatalf("create share: %d %s", r.code, r.body)
	}
	return decode[account.Share](f.t, r)
}

// get fetches a share URL (absolute, from the API) or path, with no
// credentials but the given cookies.
func (f *filesEnv) get(u string, cookies ...*http.Cookie) resp {
	f.t.Helper()
	p, _ := url.Parse(u)
	return f.do("GET", p.RequestURI(), nil, func(r *http.Request) {
		for _, c := range cookies {
			r.AddCookie(c)
		}
	})
}

func TestShareFile(t *testing.T) {
	f := newFilesEnv(t)
	os.WriteFile(filepath.Join(f.docs, "notes.md"), []byte("# Hi"), 0o644)
	sh := f.newShare(map[string]any{"mount": "docs", "path": "/notes.md"})
	if sh.Dir || !strings.HasSuffix(sh.URL, "/notes.md") || sh.ViewURL != sh.URL+"?view" {
		t.Fatalf("share: %+v", sh)
	}

	r := f.get(sh.URL)
	if r.code != 200 || r.body != "# Hi" {
		t.Fatalf("file: %d %q", r.code, r.body)
	}
	if r.hdr.Get("Content-Security-Policy") != share.PageCSP || r.hdr.Get("Referrer-Policy") != "no-referrer" ||
		!strings.Contains(r.hdr.Get("Content-Type"), "charset=utf-8") || r.hdr.Get("Access-Control-Allow-Origin") != "*" {
		t.Errorf("headers: %v", r.hdr)
	}
	// The token alone redirects to the file's name; other names are 404.
	base := strings.TrimSuffix(sh.URL, "notes.md")
	if r := f.get(base); r.code != http.StatusFound || !strings.HasSuffix(r.hdr.Get("Location"), "/notes.md") {
		t.Errorf("bare token: %d %v", r.code, r.hdr.Get("Location"))
	}
	if r := f.get(base + "other.md"); r.code != 404 {
		t.Errorf("other name: %d", r.code)
	}
	// ?view is the web app's viewer page.
	if r := f.get(sh.ViewURL); r.code != 200 || r.body == "# Hi" || !strings.Contains(r.hdr.Get("Content-Security-Policy"), "script-src 'self'") {
		t.Errorf("viewer: %d %v", r.code, r.hdr)
	} else if strings.Contains(r.body, "<head") && !strings.Contains(r.body, `"size":4`) {
		// With the app built, the page carries the file's size (a proxy may drop Content-Length).
		t.Errorf("viewer has no file info: %s", r.body)
	}
	// Unknown tokens are 404, like deleted links.
	if r := f.get("/s/" + share.NewToken() + "/notes.md"); r.code != 404 {
		t.Errorf("unknown token: %d", r.code)
	}
	if r := f.do("DELETE", "/api/nexus/shares/"+sh.ID, nil, bearer(f.userTok)); r.code != http.StatusNoContent {
		t.Fatalf("delete: %d %s", r.code, r.body)
	}
	if r := f.get(sh.URL); r.code != 404 {
		t.Errorf("after delete: %d", r.code)
	}
}

func TestShareFolder(t *testing.T) {
	f := newFilesEnv(t)
	os.MkdirAll(filepath.Join(f.docs, "site", "sub"), 0o755)
	os.WriteFile(filepath.Join(f.docs, "site", "index.html"), []byte("<h1>home</h1>"), 0o644)
	os.WriteFile(filepath.Join(f.docs, "site", "404.html"), []byte("missing"), 0o644)
	os.WriteFile(filepath.Join(f.docs, "site", "sub", "a.txt"), []byte("a"), 0o644)
	os.WriteFile(filepath.Join(f.docs, "secret.txt"), []byte("outside"), 0o644)

	sh := f.newShare(map[string]any{"mount": "docs", "path": "site", "listing": true})
	if !sh.Dir || sh.Path != "/site" || sh.ViewURL != "" || !strings.HasSuffix(sh.URL, "/") {
		t.Fatalf("share: %+v", sh)
	}
	if r := f.get(sh.URL); r.code != 200 || r.body != "<h1>home</h1>" {
		t.Errorf("index: %d %q", r.code, r.body)
	}
	if r := f.get(strings.TrimSuffix(sh.URL, "/")); r.code != http.StatusMovedPermanently {
		t.Errorf("no slash: %d", r.code)
	}
	if r := f.get(sh.URL + "sub"); r.code != http.StatusMovedPermanently || !strings.HasSuffix(r.hdr.Get("Location"), "/sub/") {
		t.Errorf("folder without slash: %d %s", r.code, r.hdr.Get("Location"))
	}
	r := f.get(sh.URL + "sub/")
	if r.code != 200 || !strings.Contains(r.body, `href="a.txt?view"`) || r.hdr.Get("Content-Security-Policy") == share.PageCSP {
		t.Errorf("listing: %d %s", r.code, r.body)
	}
	if r := f.get(sh.URL + "sub/a.txt"); r.code != 200 || r.body != "a" {
		t.Errorf("file in folder: %d %q", r.code, r.body)
	}
	// The path can't leave the shared folder (the router cleans dot
	// segments first, out of the link altogether); misses get the share's
	// 404.html.
	for _, p := range []string{"../secret.txt", "%2e%2e/secret.txt", "sub/../../secret.txt", "..%2fsecret.txt"} {
		if r := f.get(sh.URL + p); r.code == 200 || strings.Contains(r.body, "outside") {
			t.Errorf("%s: %d %q", p, r.code, r.body)
		}
	}
	if r := f.get(sh.URL + "nope"); r.code != 404 || r.body != "missing" {
		t.Errorf("miss: %d %q", r.code, r.body)
	}

	// Without listing, a folder with no index.html is 404.
	f.do("PATCH", "/api/nexus/shares/"+sh.ID, map[string]any{"listing": false}, bearer(f.userTok))
	if r := f.get(sh.URL + "sub/"); r.code != 404 {
		t.Errorf("unlisted folder: %d", r.code)
	}
}

func TestSharePassword(t *testing.T) {
	f := newFilesEnv(t)
	os.WriteFile(filepath.Join(f.docs, "a.txt"), []byte("secret"), 0o644)
	sh := f.newShare(map[string]any{"mount": "docs", "path": "/a.txt", "password": "open sesame"})
	if !sh.HasPassword {
		t.Fatalf("share: %+v", sh)
	}
	r := f.get(sh.URL)
	if r.code != http.StatusUnauthorized || strings.Contains(r.body, "secret") || !strings.Contains(r.body, `type="password"`) {
		t.Fatalf("locked: %d %s", r.code, r.body)
	}
	post := func(pw string) resp {
		p, _ := url.Parse(sh.URL)
		return f.do("POST", p.RequestURI(), "password="+url.QueryEscape(pw), func(r *http.Request) {
			r.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		})
	}
	if r := post("wrong"); r.code != http.StatusUnauthorized || !strings.Contains(r.body, "isn&#39;t right") {
		t.Errorf("wrong password: %d %s", r.code, r.body)
	}
	r = post("open sesame")
	if r.code != http.StatusSeeOther {
		t.Fatalf("right password: %d %s", r.code, r.body)
	}
	ck := (&http.Response{Header: r.hdr}).Cookies()
	if len(ck) != 1 || ck[0].Path != "/s/"+strings.Split(strings.TrimPrefix(sh.URL, "http://example.com/s/"), "/")[0]+"/" || !ck[0].HttpOnly {
		t.Fatalf("cookie: %+v", ck)
	}
	r = f.get(sh.URL, ck[0])
	if r.code != 200 || r.body != "secret" {
		t.Errorf("with cookie: %d %q", r.code, r.body)
	}
	// Other origins may not read a password-protected link.
	if r.hdr.Get("Access-Control-Allow-Origin") != "" {
		t.Errorf("CORS on a password link: %v", r.hdr)
	}
	// A new password locks out the old cookie.
	f.do("PATCH", "/api/nexus/shares/"+sh.ID, map[string]any{"password": "new one"}, bearer(f.userTok))
	if r := f.get(sh.URL, ck[0]); r.code != http.StatusUnauthorized {
		t.Errorf("old cookie after new password: %d", r.code)
	}
	// Removing the password opens the link.
	f.do("PATCH", "/api/nexus/shares/"+sh.ID, map[string]any{"password": ""}, bearer(f.userTok))
	if r := f.get(sh.URL); r.code != 200 {
		t.Errorf("no password: %d", r.code)
	}
}

func TestSharePasswordCountsTowardsSignInLimit(t *testing.T) {
	f := newFilesEnv(t)
	os.WriteFile(filepath.Join(f.docs, "a.txt"), []byte("x"), 0o644)
	sh := f.newShare(map[string]any{"mount": "docs", "path": "/a.txt", "password": "right"})
	p, _ := url.Parse(sh.URL)
	var last resp
	for i := 0; i <= MaxFailedSignIns; i++ {
		last = f.do("POST", p.RequestURI(), "password=wrong", func(r *http.Request) {
			r.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		})
	}
	if last.code != http.StatusTooManyRequests {
		t.Errorf("after %d failures: %d", MaxFailedSignIns+1, last.code)
	}
	// The same address is blocked on DAV too.
	if r := f.req("PROPFIND", "/", ""); r.code != http.StatusTooManyRequests {
		t.Errorf("DAV after share failures: %d", r.code)
	}
}

func TestShareExpiry(t *testing.T) {
	f := newFilesEnv(t)
	os.WriteFile(filepath.Join(f.docs, "a.txt"), []byte("x"), 0o644)
	past := f.do("POST", "/api/nexus/shares", map[string]any{"mount": "docs", "path": "/a.txt",
		"expires": time.Now().Add(-time.Hour).UTC().Format(time.RFC3339)}, bearer(f.userTok))
	if past.code != http.StatusUnprocessableEntity {
		t.Errorf("past expiry: %d", past.code)
	}
	sh := f.newShare(map[string]any{"mount": "docs", "path": "/a.txt",
		"expires": time.Now().Add(time.Hour).UTC().Format(time.RFC3339)})
	if sh.Expires == "" {
		t.Fatalf("share: %+v", sh)
	}
	if r := f.get(sh.URL); r.code != 200 {
		t.Errorf("before expiry: %d", r.code)
	}
	rec, _ := f.app.FindRecordById(schema.Shares, sh.ID)
	rec.Set("expires", time.Now().Add(-time.Minute).UTC())
	if err := f.app.Save(rec); err != nil {
		t.Fatal(err)
	}
	if r := f.get(sh.URL); r.code != 404 {
		t.Errorf("after expiry: %d", r.code)
	}
}

func TestShareAccessIsOwnersOnly(t *testing.T) {
	f := newFilesEnv(t)
	os.WriteFile(filepath.Join(f.docs, "a.txt"), []byte("x"), 0o644)
	sh := f.newShare(map[string]any{"mount": "docs", "path": "/a.txt"})
	_, other := f.user("bob@example.com")
	if r := f.do("DELETE", "/api/nexus/shares/"+sh.ID, nil, bearer(other)); r.code != 404 {
		t.Errorf("other user's delete: %d", r.code)
	}
	if r := f.do("POST", "/api/nexus/shares", map[string]any{"mount": "docs", "path": "/a.txt"}, bearer(other)); r.code != 404 {
		t.Errorf("other user's mount: %d", r.code)
	}
	if l := decode[[]account.Share](t, f.do("GET", "/api/nexus/shares", nil, bearer(other))); len(l) != 0 {
		t.Errorf("other user's list: %+v", l)
	}
	if r := f.do("POST", "/api/nexus/shares", map[string]any{"mount": "docs", "path": "/missing"}, bearer(f.userTok)); r.code != 404 {
		t.Errorf("missing path: %d", r.code)
	}
	for _, p := range []string{"/", "", ".", "/sub/.."} {
		if r := f.do("POST", "/api/nexus/shares", map[string]any{"mount": "docs", "path": p}, bearer(f.userTok)); r.code != http.StatusUnprocessableEntity {
			t.Errorf("whole mount %q: %d", p, r.code)
		}
	}
	l := decode[[]account.Share](t, f.do("GET", "/api/nexus/shares?mount=docs&path=a.txt", nil, bearer(f.userTok)))
	if len(l) != 1 || l[0].ID != sh.ID {
		t.Errorf("filtered list: %+v", l)
	}
}
