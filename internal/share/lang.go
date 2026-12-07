package share

import (
	"net/http"

	"golang.org/x/text/language"
)

// langCookie holds the language chosen in the web app's language menu
// (web/src/i18n/lang.ts).
const langCookie = "nexus_lang"

// texts are what Nexus's own share pages say in one language. The viewer
// (?view) is part of the web app and has its own.
type texts struct {
	Tag                                  string // for <html lang>
	Needed, Heading, Password, Open      string // the password form
	Wrong, TooMany                       string
	Empty                                string // a listing
	Missing, NoStorage, NoFile, NoFolder string // plain-text errors
}

var languages = map[string]texts{
	"en": {
		Tag: "en", Needed: "Password needed", Heading: "This link needs a password", Password: "Password", Open: "Open",
		Wrong: "That password isn't right.", TooMany: "Too many wrong passwords. Try again in a few minutes.",
		Empty: "This folder is empty.", Missing: "404 page not found",
		NoStorage: "the storage for this link is unavailable", NoFile: "the file can't be read", NoFolder: "the folder can't be read",
	},
	"zh": {
		Tag: "zh-Hans", Needed: "需要密码", Heading: "此链接需要密码", Password: "密码", Open: "打开",
		Wrong: "密码不正确。", TooMany: "密码错误次数过多，请几分钟后再试。",
		Empty: "此文件夹为空。", Missing: "404 页面不存在",
		NoStorage: "此链接的存储不可用", NoFile: "无法读取文件", NoFolder: "无法读取文件夹",
	},
	"ja": {
		Tag: "ja", Needed: "パスワードが必要です", Heading: "パスワードを入力してください", Password: "パスワード", Open: "開く",
		Wrong: "パスワードが違います。", TooMany: "パスワードの間違いが多すぎます。数分後にもう一度お試しください。",
		Empty: "このフォルダーは空です。", Missing: "404 ページが見つかりません",
		NoStorage: "このリンクのストレージを利用できません", NoFile: "ファイルを読み込めません", NoFolder: "フォルダーを読み込めません",
	},
}

// textsFor picks the language as the web app does: the one chosen there,
// else the first the browser asks for that Nexus has, else English.
func textsFor(r *http.Request) texts {
	if c, err := r.Cookie(langCookie); err == nil {
		if t, ok := languages[c.Value]; ok {
			return t
		}
	}
	tags, _, _ := language.ParseAcceptLanguage(r.Header.Get("Accept-Language"))
	for _, tag := range tags {
		base, _ := tag.Base()
		if t, ok := languages[base.String()]; ok {
			return t
		}
	}
	return languages["en"]
}
