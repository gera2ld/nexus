package account

import (
	"context"
	"net/http"
	"net/url"
	"path"
	"strings"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/types"
	"github.com/danielgtaylor/huma/v2"

	"nexus/internal/schema"
	"nexus/internal/share"
)

// MaxSharesPerUser bounds share links per account.
const MaxSharesPerUser = 1000

// Share is a share link as the dashboard shows it.
type Share struct {
	ID          string `json:"id"`
	Mount       string `json:"mount"`
	Path        string `json:"path" doc:"Inside the mount, e.g. /photos or /notes.md"`
	Dir         bool   `json:"dir" doc:"Whether it shares a folder"`
	URL         string `json:"url" doc:"The link: a folder's site or listing, or the file itself"`
	ViewURL     string `json:"viewUrl,omitempty" doc:"Files only: the file in Nexus's viewer"`
	Expires     string `json:"expires" doc:"Empty: never"`
	HasPassword bool   `json:"hasPassword"`
	Listing     bool   `json:"listing" doc:"Folders only: list the files when there's no index.html"`
	Created     string `json:"created"`
	LastAccess  string `json:"lastAccess"`
}

type listSharesInput struct {
	Mount string `query:"mount" doc:"Only links in this mount"`
	Path  string `query:"path" doc:"With mount: only links to this path"`
}

type createShareInput struct {
	Body struct {
		Mount    string `json:"mount" minLength:"1"`
		Path     string `json:"path" minLength:"1" maxLength:"4096" doc:"A file or folder inside the mount; not the mount itself"`
		Expires  string `json:"expires,omitempty" format:"date-time" doc:"Optional; must be in the future"`
		Password string `json:"password,omitempty" maxLength:"72" doc:"Optional"`
		Listing  bool   `json:"listing,omitempty" doc:"Folders only"`
	}
}

type updateShareInput struct {
	ID   string `path:"id"`
	Body struct {
		Expires  *string `json:"expires,omitempty" doc:"Omit to keep; empty: never"`
		Password *string `json:"password,omitempty" maxLength:"72" doc:"Omit to keep; empty removes it"`
		Listing  *bool   `json:"listing,omitempty"`
	}
}

func (h *handlers) registerShares(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "list-shares", Method: http.MethodGet, Path: "/shares", Tags: []string{"shares"},
		Summary: "List share links, newest first",
	}, h.listShares)
	huma.Register(api, huma.Operation{
		OperationID: "create-share", Method: http.MethodPost, Path: "/shares", Tags: []string{"shares"},
		Summary: "Make a share link to a file or folder", DefaultStatus: http.StatusCreated,
	}, h.createShare)
	huma.Register(api, huma.Operation{
		OperationID: "update-share", Method: http.MethodPatch, Path: "/shares/{id}", Tags: []string{"shares"},
		Summary: "Change a share link's expiry, password or listing; the link stays the same",
	}, h.updateShare)
	huma.Register(api, huma.Operation{
		OperationID: "delete-share", Method: http.MethodDelete, Path: "/shares/{id}", Tags: []string{"shares"},
		Summary: "Delete a share link; it stops working at once", DefaultStatus: http.StatusNoContent,
	}, h.deleteShare)
}

func (h *handlers) shareView(r *http.Request, rec *core.Record, mounts map[string]string) Share {
	p := rec.GetString("path")
	dir := rec.GetBool("dir")
	link := requestOrigin(r) + share.Prefix + rec.GetString("token") + "/"
	v := Share{
		ID: rec.Id, Mount: mounts[rec.GetString("mount")], Path: p, Dir: dir,
		Expires: rec.GetString("expires"), HasPassword: rec.GetString("password_hash") != "",
		Listing: rec.GetBool("listing"), Created: rec.GetString("created"), LastAccess: rec.GetString("last_access"),
	}
	if dir {
		v.URL = link
	} else {
		v.URL = link + url.PathEscape(path.Base(p))
		v.ViewURL = v.URL + "?view"
	}
	return v
}

// mountNames maps the user's mount ids to names.
func (h *handlers) mountNames(uid string) (map[string]string, error) {
	recs, err := h.mgr.List(uid)
	if err != nil {
		return nil, err
	}
	out := make(map[string]string, len(recs))
	for _, r := range recs {
		out[r.Id] = r.GetString("name")
	}
	return out, nil
}

func (h *handlers) listShares(ctx context.Context, in *listSharesInput) (*body[[]Share], error) {
	c := from(ctx)
	mounts, err := h.mountNames(c.user.Id)
	if err != nil {
		return nil, err
	}
	filter, params := "owner = {:u}", dbx.Params{"u": c.user.Id}
	if in.Mount != "" {
		id := ""
		for k, v := range mounts {
			if v == in.Mount {
				id = k
			}
		}
		filter += " && mount = {:m}"
		params["m"] = id
		if in.Path != "" {
			filter += " && path = {:p}"
			params["p"] = cleanSharePath(in.Path)
		}
	}
	recs, err := h.app.FindRecordsByFilter(schema.Shares, filter, "-created", 0, 0, params)
	if err != nil {
		return nil, err
	}
	out := make([]Share, 0, len(recs))
	for _, r := range recs {
		out = append(out, h.shareView(c.req, r, mounts))
	}
	return &body[[]Share]{out}, nil
}

func cleanSharePath(p string) string { return path.Clean("/" + p) }

func (h *handlers) createShare(ctx context.Context, in *createShareInput) (*body[Share], error) {
	c := from(ctx)
	uid := c.user.Id
	mount, err := h.app.FindFirstRecordByFilter(schema.Mounts, "user = {:u} && name = {:n}",
		dbx.Params{"u": uid, "n": in.Body.Mount})
	if err != nil {
		return nil, huma.Error404NotFound("No such mount.")
	}
	p := cleanSharePath(in.Body.Path)
	if p == "/" {
		return nil, huma.Error422UnprocessableEntity("Share a file or folder inside the mount, not the whole mount.")
	}
	mt, err := h.mgr.Get(ctx, uid, mount.GetString("name"))
	if err != nil {
		return nil, huma.Error502BadGateway("The storage for this mount is unavailable.")
	}
	node, err := mt.VFS.Stat(p)
	if err != nil {
		return nil, huma.Error404NotFound("No such file or folder.")
	}
	n, err := h.app.CountRecords(schema.Shares, dbx.HashExp{"owner": uid})
	if err != nil {
		return nil, err
	}
	if n >= MaxSharesPerUser {
		return nil, huma.Error422UnprocessableEntity("Too many share links; delete some first.")
	}
	coll, err := h.app.FindCollectionByNameOrId(schema.Shares)
	if err != nil {
		return nil, err
	}
	rec := core.NewRecord(coll)
	rec.Set("owner", uid)
	rec.Set("mount", mount.Id)
	rec.Set("path", p)
	rec.Set("dir", node.IsDir())
	rec.Set("token", share.NewToken())
	rec.Set("listing", in.Body.Listing && node.IsDir())
	if err := setExpiry(rec, in.Body.Expires); err != nil {
		return nil, err
	}
	if err := setSharePassword(rec, in.Body.Password); err != nil {
		return nil, err
	}
	if err := h.app.Save(rec); err != nil {
		return nil, err
	}
	return &body[Share]{h.shareView(c.req, rec, map[string]string{mount.Id: mount.GetString("name")})}, nil
}

func (h *handlers) findShare(ctx context.Context, id string) (*core.Record, error) {
	rec, err := h.app.FindFirstRecordByFilter(schema.Shares, "id = {:id} && owner = {:u}",
		dbx.Params{"id": id, "u": from(ctx).user.Id})
	if err != nil {
		return nil, huma.Error404NotFound("No such share link.") // also for other users' links
	}
	return rec, nil
}

func (h *handlers) updateShare(ctx context.Context, in *updateShareInput) (*body[Share], error) {
	rec, err := h.findShare(ctx, in.ID)
	if err != nil {
		return nil, err
	}
	if in.Body.Expires != nil {
		if err := setExpiry(rec, *in.Body.Expires); err != nil {
			return nil, err
		}
	}
	if in.Body.Password != nil {
		if err := setSharePassword(rec, *in.Body.Password); err != nil {
			return nil, err
		}
	}
	if in.Body.Listing != nil {
		rec.Set("listing", *in.Body.Listing && rec.GetBool("dir"))
	}
	if err := h.app.Save(rec); err != nil {
		return nil, err
	}
	mounts, err := h.mountNames(from(ctx).user.Id)
	if err != nil {
		return nil, err
	}
	return &body[Share]{h.shareView(from(ctx).req, rec, mounts)}, nil
}

func (h *handlers) deleteShare(ctx context.Context, in *idPath) (*struct{}, error) {
	rec, err := h.findShare(ctx, in.ID)
	if err != nil {
		return nil, err
	}
	return nil, h.app.Delete(rec)
}

// setExpiry sets or clears (empty) a share's expiry, which must be ahead.
func setExpiry(rec *core.Record, s string) error {
	if strings.TrimSpace(s) == "" {
		rec.Set("expires", "")
		return nil
	}
	t, err := time.Parse(time.RFC3339, s)
	if err != nil {
		return huma.Error422UnprocessableEntity("Expiry must be a date and time, e.g. 2027-01-31T23:59:00Z.")
	}
	if !t.After(time.Now()) {
		return huma.Error422UnprocessableEntity("Expiry must be in the future.")
	}
	dt, _ := types.ParseDateTime(t.UTC())
	rec.Set("expires", dt)
	return nil
}

// setSharePassword sets or clears (empty) a share's password. A new
// password signs out everyone who typed the old one.
func setSharePassword(rec *core.Record, pw string) error {
	if pw == "" {
		rec.Set("password_hash", "")
		return nil
	}
	hash, err := share.HashPassword(pw)
	if err != nil {
		return huma.Error422UnprocessableEntity("That password can't be used.")
	}
	rec.Set("password_hash", hash)
	return nil
}
