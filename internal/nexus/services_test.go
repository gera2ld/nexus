package nexus

import (
	"net/http"
	"strings"
	"testing"

	"ganigeorgiev.com/pocketbase/pocketbase/core"

	"nexus/internal/account"
	"nexus/internal/schema"
)

func mustUser(t *testing.T, app core.App, id string) *core.Record {
	t.Helper()
	u, err := app.FindRecordById(schema.Users, id)
	if err != nil {
		t.Fatal(err)
	}
	return u
}

// setService sets an admin switch on the user, as the PocketBase admin UI would.
func setService(t *testing.T, app core.App, u *core.Record, field string, on bool) {
	t.Helper()
	u = mustUser(t, app, u.Id)
	u.Set(field, on)
	if err := app.Save(u); err != nil {
		t.Fatal(err)
	}
}

func TestServiceOffRefusesSync(t *testing.T) {
	s := newServer(t)
	u, tok := s.user("ada@example.com")
	pw := s.newPassword(tok, "laptop", "cal", "card")
	creds := basic("ada@example.com", pw.Secret)
	home := "/dav/" + u.Id + "/"

	setService(t, s.app, u, "calendars_enabled", false)
	for path, want := range map[string]int{
		home:                         http.StatusMultiStatus,
		home + "calendars/":          http.StatusForbidden,
		home + "calendars/personal/": http.StatusForbidden,
		home + "contacts/contacts/":  http.StatusMultiStatus,
	} {
		if got := s.propfind(path, creds); got != want {
			t.Errorf("calendars off, %s: got %d, want %d", path, got, want)
		}
	}
	r := s.do("PROPFIND", home+"calendars/personal/", propfind, func(r *http.Request) { creds(r); r.Header.Set("Depth", "0") })
	if !strings.Contains(r.body, "Calendars are turned off") {
		t.Errorf("refusal body %q: want it to say calendars are off", r.body)
	}

	// Discovery leaves the turned-off home set out.
	const homeSets = `<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="urn:ietf:params:xml:ns:carddav">` +
		`<d:prop><c:calendar-home-set/><a:addressbook-home-set/></d:prop></d:propfind>`
	disc := func() string {
		return s.do("PROPFIND", home, homeSets, func(r *http.Request) { creds(r); r.Header.Set("Depth", "0") }).body
	}
	if b := disc(); strings.Contains(b, "/calendars/</") || !strings.Contains(b, "/contacts/</") {
		t.Errorf("discovery with calendars off:\n%s", b)
	}

	// Both off: nothing is left, discovery included.
	setService(t, s.app, u, "contacts_enabled", false)
	r = s.do("PROPFIND", home, propfind, func(r *http.Request) { creds(r); r.Header.Set("Depth", "0") })
	if r.code != http.StatusForbidden || !strings.Contains(r.body, "Calendars and contacts are turned off") {
		t.Errorf("both off, discovery: %d %q", r.code, r.body)
	}

	// Back on: the same App Password works again, data intact.
	setService(t, s.app, u, "calendars_enabled", true)
	setService(t, s.app, u, "contacts_enabled", true)
	if got := s.propfind(home+"calendars/personal/", creds); got != http.StatusMultiStatus {
		t.Errorf("calendars back on: got %d, want 207", got)
	}
	if b := disc(); !strings.Contains(b, "/calendars/</") {
		t.Errorf("discovery with calendars back on:\n%s", b)
	}
}

func TestServiceOffInAccountAPI(t *testing.T) {
	s := newServer(t)
	u, tok := s.user("ada@example.com")
	old := s.newPassword(tok, "old", "cal", "files")
	setService(t, s.app, u, "calendars_enabled", false)

	me := decode[account.Me](t, s.do("GET", "/api/nexus/me", nil, bearer(tok)))
	if me.Calendars || !me.Contacts {
		t.Errorf("me: calendars %v, contacts %v; want false, true", me.Calendars, me.Contacts)
	}

	for _, c := range []struct {
		method, path string
		body         any
	}{
		{"GET", "/api/nexus/calendars", nil},
		{"GET", "/api/nexus/calendars/personal", nil},
		{"POST", "/api/nexus/calendars", map[string]any{"name": "Work"}},
		{"PATCH", "/api/nexus/calendars/personal", map[string]any{"name": "Mine"}},
		{"DELETE", "/api/nexus/calendars/personal", nil},
	} {
		if r := s.do(c.method, c.path, c.body, bearer(tok)); r.code != http.StatusForbidden {
			t.Errorf("%s %s with calendars off: %d %s", c.method, c.path, r.code, r.body)
		}
	}
	if r := s.do("GET", "/api/nexus/addressbooks", nil, bearer(tok)); r.code != http.StatusOK {
		t.Errorf("address books with only calendars off: %d %s", r.code, r.body)
	}

	// No new App Password gets the turned-off scope …
	r := s.do("POST", "/api/nexus/app-passwords", map[string]any{"label": "new", "scopes": []string{"cal", "card"}}, bearer(tok))
	if r.code != http.StatusUnprocessableEntity {
		t.Errorf("create with cal while off: %d %s", r.code, r.body)
	}
	r = s.do("PATCH", "/api/nexus/app-passwords/"+s.newPassword(tok, "files", "files").ID,
		map[string]any{"scopes": []string{"cal", "files"}}, bearer(tok))
	if r.code != http.StatusUnprocessableEntity {
		t.Errorf("adding cal while off: %d %s", r.code, r.body)
	}
	// … but one that had it keeps it through an edit, for when it's back.
	r = s.do("PATCH", "/api/nexus/app-passwords/"+old.ID, map[string]any{"label": "renamed", "scopes": []string{"cal", "files"}}, bearer(tok))
	if r.code != http.StatusOK {
		t.Errorf("editing a password that had cal: %d %s", r.code, r.body)
	}
}

func TestUsersCannotTurnServicesBackOn(t *testing.T) {
	s := newServer(t)
	u, tok := s.user("ada@example.com")
	setService(t, s.app, u, "calendars_enabled", false)

	path := "/api/collections/users/records/" + u.Id
	for _, body := range []map[string]any{
		{"calendars_enabled": true},
		{"contacts_enabled": false},
		{"name": "Ada", "calendars_enabled": true},
	} {
		if r := s.do("PATCH", path, body, bearer(tok)); r.code < 400 {
			t.Errorf("user PATCH %v: got %d, want refused", body, r.code)
		}
	}
	if mustUser(t, s.app, u.Id).GetBool("calendars_enabled") {
		t.Error("the user turned calendars back on")
	}
	// Other fields stay theirs to edit.
	if r := s.do("PATCH", path, map[string]any{"name": "Ada"}, bearer(tok)); r.code != http.StatusOK {
		t.Errorf("user renaming themself: %d %s", r.code, r.body)
	}
}

func TestServicesOffForNewUsers(t *testing.T) {
	s := newServer(t)
	users, err := s.app.FindCollectionByNameOrId(schema.Users)
	if err != nil {
		t.Fatal(err)
	}
	u := core.NewRecord(users)
	u.SetEmail("new@example.com")
	u.SetPassword("correct horse battery staple")
	if err := s.app.Save(u); err != nil {
		t.Fatal(err)
	}
	tok, err := u.NewAuthToken()
	if err != nil {
		t.Fatal(err)
	}

	me := decode[account.Me](t, s.do("GET", "/api/nexus/me", nil, bearer(tok)))
	if me.Calendars || me.Contacts {
		t.Errorf("new user: calendars %v, contacts %v; want both off", me.Calendars, me.Contacts)
	}
	pw := s.newPassword(tok, "files", "files")
	if got := s.propfind("/dav/files/"+u.Id+"/", basic("new@example.com", pw.Secret)); got != http.StatusMultiStatus {
		t.Errorf("files for a new user: got %d, want 207", got)
	}
	if r := s.do("GET", "/api/nexus/calendars", nil, bearer(tok)); r.code != http.StatusForbidden {
		t.Errorf("calendars for a new user: %d %s", r.code, r.body)
	}
	// Turned on, the default calendar created with the user is there.
	setService(t, s.app, u, "calendars_enabled", true)
	if r := s.do("GET", "/api/nexus/calendars/personal", nil, bearer(tok)); r.code != http.StatusOK {
		t.Errorf("default calendar once turned on: %d %s", r.code, r.body)
	}
}
