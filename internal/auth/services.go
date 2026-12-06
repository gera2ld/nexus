package auth

import (
	"context"
	"slices"
	"strings"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
)

// Calendars and contacts are off for a user until an admin turns them on,
// with a field on the user record. A service that is off is refused to
// every App Password, whatever its scopes, and to the dashboard API; the
// user's data stays and comes back when the service is turned on again.
var services = []struct{ scope, field, name string }{
	{ScopeCal, "calendars_enabled", "calendars"},
	{ScopeCard, "contacts_enabled", "contacts"},
}

// OffScopes lists the scopes whose services are turned off for user.
func OffScopes(user *core.Record) []string {
	var off []string
	for _, s := range services {
		if !user.GetBool(s.field) {
			off = append(off, s.scope)
		}
	}
	return off
}

// ServiceOff reports whether the service scope reaches is off for user.
func ServiceOff(user *core.Record, scope string) bool {
	return slices.Contains(OffScopes(user), scope)
}

// ServiceOffMessage is the error text for turned-off services, named by
// the scopes that reach them.
func ServiceOffMessage(scopes ...string) string {
	var names []string
	for _, s := range services {
		if slices.Contains(scopes, s.scope) {
			names = append(names, s.name)
		}
	}
	if len(names) == 0 {
		return "This service is turned off for this account."
	}
	msg := strings.Join(names, " and ")
	return strings.ToUpper(msg[:1]) + msg[1:] + " are turned off for this account."
}

type offScopesKey struct{}

// WithOffScopes attaches the user's turned-off services to ctx.
func WithOffScopes(ctx context.Context, off []string) context.Context {
	return context.WithValue(ctx, offScopesKey{}, off)
}

// ScopeOffIn reports whether ctx says the service scope reaches is off.
func ScopeOffIn(ctx context.Context, scope string) bool {
	off, _ := ctx.Value(offScopesKey{}).([]string)
	return slices.Contains(off, scope)
}
