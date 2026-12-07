package account

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/apis"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/router"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/types"
	"github.com/danielgtaylor/huma/v2"
	"github.com/go-webauthn/webauthn/protocol"
	"github.com/go-webauthn/webauthn/webauthn"

	"nexus/internal/schema"
)

// MaxPasskeysPerUser bounds passkeys per account.
const MaxPasskeysPerUser = 20

// Passkeys are a second way to sign in to the dashboard, beside the account
// password (docs/WEB.md). Signing in ends in PocketBase's own auth response,
// so everything after it is the same for both.

var errNoAppURL = errors.New("passkeys need a valid Application URL in the PocketBase settings")

// relyingParty ties passkeys to the Application URL in PocketBase's
// settings, not to the Host header, which clients choose. On localhost any
// port will do, for the web app's dev server.
func relyingParty(app core.App, r *http.Request) (*webauthn.WebAuthn, error) {
	u, err := url.Parse(strings.TrimSpace(app.Settings().Meta.AppURL))
	if err != nil || u.Hostname() == "" {
		return nil, errNoAppURL
	}
	origins := []string{u.Scheme + "://" + u.Host}
	if host, err := url.Parse("http://" + r.Host); err == nil && u.Hostname() == "localhost" && host.Hostname() == "localhost" {
		origins = append(origins, "http://"+host.Host)
	}
	resident := true
	rp, err := webauthn.New(&webauthn.Config{
		RPID:                  u.Hostname(),
		RPDisplayName:         "Nexus",
		RPOrigins:             origins,
		AttestationPreference: protocol.PreferNoAttestation,
		// The passkey replaces both the email and the password, so it must
		// name its user and check that they're the one using it.
		AuthenticatorSelection: protocol.AuthenticatorSelection{
			RequireResidentKey: &resident,
			ResidentKey:        protocol.ResidentKeyRequirementRequired,
			UserVerification:   protocol.VerificationRequired,
		},
	})
	if err != nil {
		return nil, fmt.Errorf("%w: %w", errNoAppURL, err)
	}
	return rp, nil
}

// passkeyUser is a user as go-webauthn wants one.
type passkeyUser struct {
	rec   *core.Record
	creds []webauthn.Credential
}

func (u passkeyUser) WebAuthnID() []byte                         { return []byte(u.rec.Id) }
func (u passkeyUser) WebAuthnName() string                       { return u.rec.Email() }
func (u passkeyUser) WebAuthnCredentials() []webauthn.Credential { return u.creds }
func (u passkeyUser) WebAuthnDisplayName() string {
	if name := u.rec.GetString("name"); name != "" {
		return name
	}
	return u.rec.Email()
}

func credentialID(id []byte) string { return base64.RawURLEncoding.EncodeToString(id) }

// ---- challenges ----

const (
	challengeTTL  = 5 * time.Minute
	maxChallenges = 10000
)

// challenges holds the ceremonies under way, by challenge. Each works once.
// In memory: a restart only means trying again.
type challenges struct {
	mu   sync.Mutex
	open map[string]ceremony
}

type ceremony struct {
	session webauthn.SessionData
	expires time.Time
}

func newChallenges() *challenges { return &challenges{open: map[string]ceremony{}} }

func (c *challenges) add(s *webauthn.SessionData) {
	c.mu.Lock()
	defer c.mu.Unlock()
	now := time.Now()
	if len(c.open) >= maxChallenges {
		for k, v := range c.open {
			if now.After(v.expires) {
				delete(c.open, k)
			}
		}
	}
	for k := range c.open {
		if len(c.open) < maxChallenges {
			break
		}
		delete(c.open, k) // still full: any one makes room
	}
	c.open[s.Challenge] = ceremony{*s, now.Add(challengeTTL)}
}

func (c *challenges) take(challenge string) (webauthn.SessionData, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	v, ok := c.open[challenge]
	delete(c.open, challenge)
	if !ok || time.Now().After(v.expires) {
		return webauthn.SessionData{}, errors.New("unknown, used or expired challenge")
	}
	return v.session, nil
}

// ---- signing in ----

// registerPasskeySignIn adds the two public routes. They are PocketBase
// routes rather than Huma's, as they answer with PocketBase's auth response.
func registerPasskeySignIn(r *router.Router[*core.RequestEvent]) {
	open := newChallenges()

	r.POST(Prefix+"/passkeys/sign-in/options", func(e *core.RequestEvent) error {
		rp, err := relyingParty(e.App, e.Request)
		if err != nil {
			return e.Error(http.StatusConflict, "Passkeys aren't set up on this server.", err)
		}
		options, session, err := rp.BeginDiscoverableLogin(webauthn.WithUserVerification(protocol.VerificationRequired))
		if err != nil {
			return err
		}
		open.add(session)
		return e.JSON(http.StatusOK, options)
	})

	r.POST(Prefix+"/passkeys/sign-in", func(e *core.RequestEvent) error {
		user, err := passkeySignIn(e, open)
		if err != nil {
			// One answer for every reason; PocketBase's request log has the real one.
			return e.BadRequestError("That passkey didn't work.", detailed(err))
		}
		return apis.RecordAuthResponse(e, user, "passkey", nil)
	}).Bind(apis.BodyLimit(64 << 10))
}

func passkeySignIn(e *core.RequestEvent, open *challenges) (*core.Record, error) {
	rp, err := relyingParty(e.App, e.Request)
	if err != nil {
		return nil, err
	}
	// BindBody, unlike reading the body, leaves it for PocketBase's auth
	// response to read again.
	var sent map[string]any
	if err := e.BindBody(&sent); err != nil {
		return nil, err
	}
	raw, err := json.Marshal(sent)
	if err != nil {
		return nil, err
	}
	answer, err := protocol.ParseCredentialRequestResponseBytes(raw)
	if err != nil {
		return nil, err
	}
	session, err := open.take(answer.Response.CollectedClientData.Challenge)
	if err != nil {
		return nil, err
	}

	var user, passkey *core.Record
	_, cred, err := rp.ValidatePasskeyLogin(func(rawID, _ []byte) (webauthn.User, error) {
		// go-webauthn then checks that the user handle is this user's.
		var err error
		if passkey, err = e.App.FindFirstRecordByData(schema.Passkeys, "credential_id", credentialID(rawID)); err != nil {
			return nil, err
		}
		if user, err = e.App.FindRecordById(schema.Users, passkey.GetString("user")); err != nil {
			return nil, err
		}
		var c webauthn.Credential
		if err := passkey.UnmarshalJSONField("credential", &c); err != nil {
			return nil, err
		}
		return passkeyUser{user, []webauthn.Credential{c}}, nil
	}, session, answer)
	if err != nil {
		return nil, err
	}
	if cred.Authenticator.CloneWarning {
		return nil, errors.New("the passkey's use count went backwards; it may have been copied")
	}
	passkey.Set("credential", cred)
	passkey.Set("last_used_at", types.NowDateTime())
	return user, e.App.Save(passkey)
}

// detailed adds go-webauthn's developer detail, such as which origin it
// expected, which its errors leave out.
func detailed(err error) error {
	var pe *protocol.Error
	if errors.As(err, &pe) && pe.DevInfo != "" {
		return fmt.Errorf("%w: %s", err, pe.DevInfo)
	}
	return err
}

// ---- managing ----

// Passkey is what the API returns; never the key.
type Passkey struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Created    string `json:"created"`
	LastUsedAt string `json:"lastUsedAt"`
}

func viewPasskey(r *core.Record) Passkey {
	return Passkey{ID: r.Id, Name: r.GetString("name"), Created: r.GetString("created"), LastUsedAt: r.GetString("last_used_at")}
}

type passkeyOptionsInput struct {
	Body struct {
		Password string `json:"password" minLength:"1" doc:"The account password"`
	}
}

// PasskeyOptions is for PublicKeyCredential.parseCreationOptionsFromJSON.
type PasskeyOptions struct {
	PublicKey any `json:"publicKey" doc:"PublicKeyCredentialCreationOptionsJSON"`
}

type createPasskeyInput struct {
	Body struct {
		Name       string `json:"name" minLength:"1" maxLength:"100"`
		Credential any    `json:"credential" doc:"The browser's RegistrationResponseJSON"`
	}
}

type renamePasskeyInput struct {
	ID   string `path:"id"`
	Body struct {
		Name string `json:"name" minLength:"1" maxLength:"100"`
	}
}

func (h *handlers) registerPasskeys(api huma.API) {
	tags := []string{"passkeys"}
	huma.Register(api, huma.Operation{
		OperationID: "list-passkeys", Method: http.MethodGet, Path: "/passkeys", Tags: tags,
		Summary: "List passkeys, newest first",
	}, h.listPasskeys)
	huma.Register(api, huma.Operation{
		OperationID: "passkey-options", Method: http.MethodPost, Path: "/passkeys/options", Tags: tags,
		Summary:     "Start adding a passkey",
		Description: "Needs the account password, so a stolen token can't add a lasting way in.",
	}, h.passkeyOptions)
	huma.Register(api, huma.Operation{
		OperationID: "create-passkey", Method: http.MethodPost, Path: "/passkeys", Tags: tags,
		Summary: "Add the passkey the browser made from the options", DefaultStatus: http.StatusCreated,
	}, h.createPasskey)
	huma.Register(api, huma.Operation{
		OperationID: "rename-passkey", Method: http.MethodPatch, Path: "/passkeys/{id}", Tags: tags,
		Summary: "Rename a passkey",
	}, h.renamePasskey)
	huma.Register(api, huma.Operation{
		OperationID: "delete-passkey", Method: http.MethodDelete, Path: "/passkeys/{id}", Tags: tags,
		Summary: "Remove a passkey; it can't sign in any more", DefaultStatus: http.StatusNoContent,
	}, h.deletePasskey)
}

func (h *handlers) userPasskeys(ctx context.Context) ([]*core.Record, error) {
	return h.app.FindRecordsByFilter(schema.Passkeys, "user = {:u}", "-created", 0, 0, dbx.Params{"u": from(ctx).user.Id})
}

func (h *handlers) listPasskeys(ctx context.Context, _ *struct{}) (*body[[]Passkey], error) {
	recs, err := h.userPasskeys(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]Passkey, 0, len(recs))
	for _, r := range recs {
		out = append(out, viewPasskey(r))
	}
	return &body[[]Passkey]{out}, nil
}

func (h *handlers) passkeyOptions(ctx context.Context, in *passkeyOptionsInput) (*body[PasskeyOptions], error) {
	c := from(ctx)
	if h.limiter.Blocked(c.ip) {
		return nil, huma.Error429TooManyRequests("too many failed sign-ins")
	}
	if !c.user.ValidatePassword(in.Body.Password) {
		h.limiter.Fail(c.ip)
		return nil, huma.Error422UnprocessableEntity("Wrong password.")
	}
	recs, err := h.userPasskeys(ctx)
	if err != nil {
		return nil, err
	}
	if len(recs) >= MaxPasskeysPerUser {
		return nil, huma.Error422UnprocessableEntity("Too many passkeys; remove some first.")
	}
	user := passkeyUser{rec: c.user}
	for _, r := range recs {
		var cred webauthn.Credential
		if err := r.UnmarshalJSONField("credential", &cred); err != nil {
			return nil, err
		}
		user.creds = append(user.creds, cred)
	}
	rp, err := relyingParty(h.app, c.req)
	if err != nil {
		h.app.Logger().Warn("nexus: passkeys are unavailable", "error", err)
		return nil, huma.Error409Conflict("Passkeys aren't set up on this server.")
	}
	// Excluded, so a device that already has one doesn't add another.
	options, session, err := rp.BeginRegistration(user,
		webauthn.WithExclusions(webauthn.Credentials(user.creds).CredentialDescriptors()))
	if err != nil {
		return nil, err
	}
	h.passkeys.add(session)
	return &body[PasskeyOptions]{PasskeyOptions{options.Response}}, nil
}

func (h *handlers) createPasskey(ctx context.Context, in *createPasskeyInput) (*body[Passkey], error) {
	c := from(ctx)
	name := strings.TrimSpace(in.Body.Name)
	if name == "" {
		return nil, huma.Error422UnprocessableEntity("Name must not be blank.")
	}
	cred, err := h.newCredential(c, in.Body.Credential)
	if err != nil {
		h.app.Logger().Warn("nexus: passkey not added", "user", c.user.Id, "error", detailed(err))
		return nil, huma.Error422UnprocessableEntity("That passkey couldn't be added.")
	}
	coll, err := h.app.FindCollectionByNameOrId(schema.Passkeys)
	if err != nil {
		return nil, err
	}
	rec := core.NewRecord(coll)
	rec.Set("user", c.user.Id)
	rec.Set("name", name)
	rec.Set("credential_id", credentialID(cred.ID))
	rec.Set("credential", cred)
	if err := h.app.Save(rec); err != nil {
		return nil, err
	}
	return &body[Passkey]{viewPasskey(rec)}, nil
}

func (h *handlers) newCredential(c caller, answer any) (*webauthn.Credential, error) {
	rp, err := relyingParty(h.app, c.req)
	if err != nil {
		return nil, err
	}
	raw, err := json.Marshal(answer)
	if err != nil {
		return nil, err
	}
	parsed, err := protocol.ParseCredentialCreationResponseBytes(raw)
	if err != nil {
		return nil, err
	}
	session, err := h.passkeys.take(parsed.Response.CollectedClientData.Challenge)
	if err != nil {
		return nil, err
	}
	// Also checks that the challenge was given to this user.
	cred, err := rp.CreateCredential(passkeyUser{rec: c.user}, session, parsed)
	if err != nil {
		return nil, err
	}
	// Only needed to vet authenticator models, which Nexus doesn't do.
	cred.Attestation = webauthn.CredentialAttestation{}
	return cred, nil
}

func (h *handlers) findPasskey(ctx context.Context, id string) (*core.Record, error) {
	rec, err := h.app.FindFirstRecordByFilter(schema.Passkeys, "id = {:id} && user = {:u}",
		dbx.Params{"id": id, "u": from(ctx).user.Id})
	if err != nil {
		return nil, huma.Error404NotFound("No such passkey.") // also for other users' passkeys
	}
	return rec, nil
}

func (h *handlers) renamePasskey(ctx context.Context, in *renamePasskeyInput) (*body[Passkey], error) {
	rec, err := h.findPasskey(ctx, in.ID)
	if err != nil {
		return nil, err
	}
	name := strings.TrimSpace(in.Body.Name)
	if name == "" {
		return nil, huma.Error422UnprocessableEntity("Name must not be blank.")
	}
	rec.Set("name", name)
	if err := h.app.Save(rec); err != nil {
		return nil, err
	}
	return &body[Passkey]{viewPasskey(rec)}, nil
}

func (h *handlers) deletePasskey(ctx context.Context, in *idPath) (*struct{}, error) {
	rec, err := h.findPasskey(ctx, in.ID)
	if err != nil {
		return nil, err
	}
	return nil, h.app.Delete(rec)
}
