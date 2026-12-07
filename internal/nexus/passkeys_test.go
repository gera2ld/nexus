package nexus

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/go-webauthn/webauthn/protocol/webauthncbor"

	"nexus/internal/account"
	"nexus/internal/schema"
)

const (
	passkeyOrigin = "https://dav.example.com"
	testPassword  = "correct horse battery staple" // createUser's
)

// authenticator is a software passkey.
type authenticator struct {
	key    *ecdsa.PrivateKey
	id     []byte
	user   []byte
	origin string
	flags  byte // user present (1) and verified (4)
	count  uint32
}

func newAuthenticator(t *testing.T) *authenticator {
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	id := make([]byte, 32)
	rand.Read(id)
	return &authenticator{key: key, id: id, origin: passkeyOrigin, flags: 1 | 4}
}

func b64(b []byte) string { return base64.RawURLEncoding.EncodeToString(b) }

func (a *authenticator) clientData(typ, challenge string) []byte {
	b, _ := json.Marshal(map[string]any{"type": typ, "challenge": challenge, "origin": a.origin, "crossOrigin": false})
	return b
}

func (a *authenticator) authData(flags byte) []byte {
	rp := sha256.Sum256([]byte("dav.example.com"))
	return binary.BigEndian.AppendUint32(append(rp[:], flags), a.count)
}

func (a *authenticator) answer(response map[string]any) map[string]any {
	return map[string]any{"id": b64(a.id), "rawId": b64(a.id), "type": "public-key",
		"clientExtensionResults": map[string]any{}, "response": response}
}

// create answers registration options.
func (a *authenticator) create(t *testing.T, options string) map[string]any {
	t.Helper()
	var o struct {
		PublicKey struct {
			Challenge string
			User      struct{ ID string }
		}
	}
	if err := json.Unmarshal([]byte(options), &o); err != nil || o.PublicKey.Challenge == "" {
		t.Fatalf("options %s: %v", options, err)
	}
	a.user, _ = base64.RawURLEncoding.DecodeString(o.PublicKey.User.ID)
	point, err := a.key.PublicKey.Bytes() // 4, x, y
	if err != nil {
		t.Fatal(err)
	}
	cose, err := webauthncbor.Marshal(map[int]any{1: 2, 3: -7, -1: 1, -2: point[1:33], -3: point[33:]})
	if err != nil {
		t.Fatal(err)
	}
	data := append(a.authData(a.flags|0x40), make([]byte, 16)...) // AAGUID
	data = binary.BigEndian.AppendUint16(data, uint16(len(a.id)))
	data = append(append(data, a.id...), cose...)
	att, err := webauthncbor.Marshal(map[string]any{"fmt": "none", "attStmt": map[string]any{}, "authData": data})
	if err != nil {
		t.Fatal(err)
	}
	return a.answer(map[string]any{"clientDataJSON": b64(a.clientData("webauthn.create", o.PublicKey.Challenge)), "attestationObject": b64(att)})
}

// get answers sign-in options.
func (a *authenticator) get(t *testing.T, options string) map[string]any {
	t.Helper()
	var o struct{ PublicKey struct{ Challenge string } }
	if err := json.Unmarshal([]byte(options), &o); err != nil || o.PublicKey.Challenge == "" {
		t.Fatalf("options %s: %v", options, err)
	}
	client, data := a.clientData("webauthn.get", o.PublicKey.Challenge), a.authData(a.flags)
	hash := sha256.Sum256(client)
	digest := sha256.Sum256(append(append([]byte{}, data...), hash[:]...))
	sig, err := ecdsa.SignASN1(rand.Reader, a.key, digest[:])
	if err != nil {
		t.Fatal(err)
	}
	return a.answer(map[string]any{"clientDataJSON": b64(client), "authenticatorData": b64(data), "signature": b64(sig), "userHandle": b64(a.user)})
}

func newPasskeyServer(t *testing.T) *server {
	s := newServer(t)
	s.app.Settings().Meta.AppURL = passkeyOrigin + "/"
	return s
}

func (s *server) passkeyOptions(tok string) string {
	s.t.Helper()
	r := s.do("POST", "/api/nexus/passkeys/options", map[string]any{"password": testPassword}, bearer(tok))
	if r.code != http.StatusOK {
		s.t.Fatalf("passkey options: %d %s", r.code, r.body)
	}
	return r.body
}

func (s *server) addPasskey(tok string, a *authenticator) account.Passkey {
	s.t.Helper()
	r := s.do("POST", "/api/nexus/passkeys", map[string]any{"name": "Laptop", "credential": a.create(s.t, s.passkeyOptions(tok))}, bearer(tok))
	if r.code != http.StatusCreated {
		s.t.Fatalf("add passkey: %d %s", r.code, r.body)
	}
	return decode[account.Passkey](s.t, r)
}

func (s *server) signInOptions() string {
	s.t.Helper()
	r := s.do("POST", "/api/nexus/passkeys/sign-in/options", nil, nil)
	if r.code != http.StatusOK {
		s.t.Fatalf("sign-in options: %d %s", r.code, r.body)
	}
	return r.body
}

func (s *server) passkeySignIn(a *authenticator) resp {
	s.t.Helper()
	return s.do("POST", "/api/nexus/passkeys/sign-in", a.get(s.t, s.signInOptions()), nil)
}

func TestPasskeySignIn(t *testing.T) {
	s := newPasskeyServer(t)
	u, tok := s.user("ada@example.com")
	a := newAuthenticator(t)
	if r := s.passkeySignIn(a); r.code != http.StatusBadRequest {
		t.Errorf("before adding it: %d, want 400", r.code)
	}
	pk := s.addPasskey(tok, a)

	// Signing in gives a normal PocketBase token for the passkey's user.
	a.count = 1
	r := s.passkeySignIn(a)
	got := decode[struct {
		Token  string
		Record struct{ ID, Email string }
	}](t, r)
	if r.code != http.StatusOK || got.Record.ID != u.Id || got.Record.Email != "ada@example.com" {
		t.Fatalf("sign in: %d %s", r.code, r.body)
	}
	if r := s.do("GET", "/api/nexus/me", nil, bearer(got.Token)); r.code != http.StatusOK {
		t.Errorf("/me with the passkey's token: %d %s", r.code, r.body)
	}
	list := s.do("GET", "/api/nexus/passkeys", nil, bearer(tok))
	if l := decode[[]account.Passkey](t, list); len(l) != 1 || l[0].LastUsedAt == "" || strings.Contains(list.body, "publicKey") {
		t.Errorf("list: %s", list.body)
	}

	// An answer works once.
	a.count = 2
	answer := a.get(t, s.signInOptions())
	for i, want := range []int{http.StatusOK, http.StatusBadRequest} {
		if r := s.do("POST", "/api/nexus/passkeys/sign-in", answer, nil); r.code != want {
			t.Errorf("answer sent %d times: %d, want %d", i+1, r.code, want)
		}
	}

	_, _ = s.user("bob@example.com")
	bob, err := s.app.FindAuthRecordByEmail(schema.Users, "bob@example.com")
	if err != nil {
		t.Fatal(err)
	}
	for name, change := range map[string]func(*authenticator){
		"another site":       func(a *authenticator) { a.origin = "https://evil.example.com" },
		"user not verified":  func(a *authenticator) { a.flags = 1 },
		"another key":        func(a *authenticator) { a.key = newAuthenticator(t).key },
		"another user":       func(a *authenticator) { a.user = []byte(bob.Id) },
		"count went back":    func(a *authenticator) { a.count = 1 },
		"made-up credential": func(a *authenticator) { a.id = []byte("made up") },
	} {
		bad := *a
		bad.count = 10
		change(&bad)
		if r := s.passkeySignIn(&bad); r.code != http.StatusBadRequest || strings.Contains(r.body, "token") {
			t.Errorf("%s: %d %s, want 400", name, r.code, r.body)
		}
	}

	a.count = 20
	if r := s.passkeySignIn(a); r.code != http.StatusOK {
		t.Errorf("after the refused ones: %d %s", r.code, r.body)
	}
	if r := s.do("DELETE", "/api/nexus/passkeys/"+pk.ID, nil, bearer(tok)); r.code != http.StatusNoContent {
		t.Fatalf("remove: %d %s", r.code, r.body)
	}
	a.count = 21
	if r := s.passkeySignIn(a); r.code != http.StatusBadRequest {
		t.Errorf("removed passkey: %d, want 400", r.code)
	}
}

func TestAddPasskey(t *testing.T) {
	s := newPasskeyServer(t)
	_, tok := s.user("ada@example.com")
	_, bobTok := s.user("bob@example.com")
	add := func(tok string, credential any) int {
		return s.do("POST", "/api/nexus/passkeys", map[string]any{"name": "x", "credential": credential}, bearer(tok)).code
	}

	// A challenge is for the user who asked, and works once.
	if got := add(bobTok, newAuthenticator(t).create(t, s.passkeyOptions(tok))); got != http.StatusUnprocessableEntity {
		t.Errorf("Bob answering Ada's options: %d, want 422", got)
	}
	options := s.passkeyOptions(tok)
	for i, want := range []int{http.StatusCreated, http.StatusUnprocessableEntity} {
		if got := add(tok, newAuthenticator(t).create(t, options)); got != want {
			t.Errorf("options used %d times: %d, want %d", i+1, got, want)
		}
	}
	// Sign-in challenges can't add a passkey: that would skip the password.
	if got := add(tok, newAuthenticator(t).create(t, s.signInOptions())); got != http.StatusUnprocessableEntity {
		t.Errorf("sign-in options: %d, want 422", got)
	}
	for _, junk := range []any{nil, "x", map[string]any{}} {
		if got := add(tok, junk); got != http.StatusUnprocessableEntity {
			t.Errorf("credential %v: %d, want 422", junk, got)
		}
	}

	// Others' passkeys are out of reach.
	pk := s.addPasskey(tok, newAuthenticator(t))
	path := "/api/nexus/passkeys/" + pk.ID
	if r := s.do("DELETE", path, nil, bearer(bobTok)); r.code != http.StatusNotFound {
		t.Errorf("Bob removing Ada's: %d, want 404", r.code)
	}
	if r := s.do("PATCH", path, map[string]any{"name": "Mine"}, bearer(bobTok)); r.code != http.StatusNotFound {
		t.Errorf("Bob renaming Ada's: %d, want 404", r.code)
	}
	if r := s.do("PATCH", path, map[string]any{"name": "Phone"}, bearer(tok)); r.code != http.StatusOK || !strings.Contains(r.body, "Phone") {
		t.Errorf("rename: %d %s", r.code, r.body)
	}

	// The password is needed, and guesses are limited.
	for i := 0; i <= MaxFailedSignIns; i++ {
		want := http.StatusUnprocessableEntity
		if i == MaxFailedSignIns {
			want = http.StatusTooManyRequests
		}
		if r := s.do("POST", "/api/nexus/passkeys/options", map[string]any{"password": "guess"}, bearer(tok)); r.code != want {
			t.Errorf("wrong password %d: %d, want %d", i+1, r.code, want)
		}
	}
}

func TestPasskeysNeedAppURL(t *testing.T) {
	s := newPasskeyServer(t)
	s.app.Settings().Meta.AppURL = ""
	if r := s.do("POST", "/api/nexus/passkeys/sign-in/options", nil, nil); r.code != http.StatusConflict {
		t.Errorf("no Application URL: %d %s, want 409", r.code, r.body)
	}
}
