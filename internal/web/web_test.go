package web

import (
	"strings"
	"testing"
)

func TestSetTableViewer(t *testing.T) {
	// Without the app's build there's no page to carry the meta tag.
	built := strings.Contains(string(page("index.html")), "</head>")
	t.Cleanup(func() { _ = SetTableViewer(DefaultTableViewer) })
	for _, bad := range []string{"http://example.com/embed", "ftp://example.com", "not a url", "https://"} {
		if SetTableViewer(bad) == nil {
			t.Errorf("%q accepted", bad)
		}
	}
	if err := SetTableViewer("https://tables.example.com/embed?x=1"); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(current.csp, "frame-src 'self' blob: https://tables.example.com;") ||
		built && !strings.Contains(string(current.index), `content="https://tables.example.com/embed?x=1"`) {
		t.Errorf("csp %q", current.csp)
	}
	if err := SetTableViewer("http://localhost:5174/embed"); err != nil {
		t.Errorf("loopback http: %v", err)
	}
	// Empty turns it off: no frame origin, and an empty address for the app.
	if err := SetTableViewer(""); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(current.csp, "frame-src 'self' blob:;") || built && !strings.Contains(string(current.viewer), `name="nexus-table-viewer" content=""`) {
		t.Errorf("off: csp %q", current.csp)
	}
}
