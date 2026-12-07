package share

import (
	"net/http/httptest"
	"reflect"
	"testing"
)

func TestTextsFor(t *testing.T) {
	for _, c := range []struct{ cookie, accept, want string }{
		{"", "", "en"},
		{"", "zh-CN,zh;q=0.9,en;q=0.8", "zh-Hans"},
		{"", "en;q=0.5, ja", "ja"},
		{"", "fr-FR, fr;q=0.9, zh-TW;q=0.8", "zh-Hans"},
		{"", "fr", "en"},
		{"", "*", "en"},
		{"", ";;bad", "en"},
		{"ja", "zh-CN", "ja"},
		{"xx", "zh-CN", "zh-Hans"},
	} {
		r := httptest.NewRequest("GET", "/s/x/", nil)
		r.Header.Set("Accept-Language", c.accept)
		if c.cookie != "" {
			r.Header.Set("Cookie", langCookie+"="+c.cookie)
		}
		if got := textsFor(r).Tag; got != c.want {
			t.Errorf("cookie %q, Accept-Language %q: got %s, want %s", c.cookie, c.accept, got, c.want)
		}
	}
}

func TestTextsComplete(t *testing.T) {
	for lang, texts := range languages {
		v := reflect.ValueOf(texts)
		for i := range v.NumField() {
			if v.Field(i).String() == "" {
				t.Errorf("%s: %s is missing", lang, v.Type().Field(i).Name)
			}
		}
	}
}
