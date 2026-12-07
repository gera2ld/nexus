import { lang } from "./lang";

// The server's messages are in English (the API's other clients read them
// too). These are the ones people meet in the app, by their exact wording;
// any other, or one reworded on the server, shows as the server sent it.
const known: [message: RegExp, zh: string, ja: string][] = [
  // internal/account
  [/^(?:Label|Name) must not be blank\.$/, "名称不能为空。", "名前を入力してください。"],
  [
    /^Too many active App Passwords; revoke some first\.$/,
    "有效的应用专用密码过多，请先撤销一些。",
    "有効なアプリパスワードが多すぎます。先にいくつか無効にしてください。",
  ],
  [/^Wrong password\.$/, "密码错误。", "パスワードが違います。"],
  [/^Too many passkeys; remove some first\.$/, "通行密钥过多，请先移除一些。", "パスキーが多すぎます。先にいくつか削除してください。"],
  [/^That passkey couldn't be added\.$/, "无法添加此通行密钥。", "このパスキーを追加できませんでした。"],
  [/^Passkeys aren't set up on this server\.$/, "此服务器尚未设置通行密钥。", "このサーバーではパスキーが設定されていません。"],
  [/^No such passkey\.$/, "此通行密钥不存在。", "このパスキーはありません。"],
  [/^No such App Password\.$/, "此应用专用密码不存在。", "このアプリパスワードはありません。"],
  [/^This App Password is revoked\.$/, "此应用专用密码已撤销。", "このアプリパスワードは無効です。"],
  [
    /^.+ (?:is|are) turned off for this account\.$/,
    "管理员已为此账户关闭该服务。",
    "このサービスは、このアカウントではオフになっています。",
  ],
  [/^No such calendar\.$/, "此日历不存在。", "このカレンダーはありません。"],
  [/^No such address book\.$/, "此通讯录不存在。", "このアドレス帳はありません。"],
  [/^No such share link\.$/, "此分享链接不存在。", "この共有リンクはありません。"],
  [/^No such file or folder\.$/, "此文件或文件夹不存在。", "このファイルまたはフォルダーはありません。"],
  [/^Too many share links; delete some first\.$/, "分享链接过多，请先删除一些。", "共有リンクが多すぎます。先にいくつか削除してください。"],
  [/^Expiry must be in the future\.$/, "失效时间必须晚于现在。", "有効期限には将来の日時を指定してください。"],
  [/^That password can't be used\.$/, "无法使用此密码。", "このパスワードは使えません。"],
  // internal/auth/paths.go
  [
    /^(".+") (?:isn't a valid path|aren't valid paths): use [^;]+$/,
    "路径无效：$1。请使用 /files/…、/calendars/ 或 /contacts/，或其中的某个日历或通讯录。",
    "無効なパスです: $1。/files/…、/calendars/、/contacts/、またはその中のカレンダーやアドレス帳を指定してください。",
  ],
  [/^(".+") must not contain (?:a backslash|\.\.)$/, "路径不能包含反斜杠或“..”：$1", "パスに \\ や .. は使えません: $1"],
  [/^at most (\d+) paths are allowed$/, "最多允许 $1 个路径。", "指定できるパスは $1 個までです。"],
  [/^paths are too long$/, "路径过长。", "パスが長すぎます。"],
  // internal/admin
  [
    /^(.+) is used by (\d+) mounts?; delete those first\.$/,
    "“$1”正被 $2 个挂载使用，请先删除这些挂载。",
    "「$1」は $2 個のマウントで使われています。先に削除してください。",
  ],
  [/^Name: Value must be unique.*$/, "此名称已被使用。", "この名前はすでに使われています。"],
  [/^No such storage account\.$/, "此存储账户不存在。", "このストレージアカウントはありません。"],
  [/^No such folder: (.*)$/, "文件夹不存在：$1", "フォルダーがありません: $1"],
  [/^that is a file, not a folder$/, "这是文件，不是文件夹。", "これはフォルダーではなくファイルです。"],
  [
    /^Remote path: must be an absolute directory, like (.+)\.$/,
    "远程路径必须是绝对路径，例如 $1。",
    "リモートパスには絶対パスを指定してください（例: $1）。",
  ],
  [/^Remote path: must not contain \.+$/, "远程路径不能包含“..”。", "リモートパスに .. は使えません。"],
  [
    /^Remote path: must be bucket or .+$/,
    "远程路径应为 bucket 或 bucket/prefix，不以 / 开头；留空表示所有存储桶。",
    "リモートパスは bucket か bucket/prefix の形式で、先頭に / を付けずに指定してください。空欄ならすべてのバケットです。",
  ],
  [
    /^Remote path: must be a folder under .+$/,
    "远程路径应为服务器 URL 下的文件夹，不以 / 开头；留空表示 URL 本身。",
    "リモートパスには URL 以下のフォルダーを、先頭に / を付けずに指定してください。空欄なら URL 自体です。",
  ],
  // internal/files, and the plain statuses WebDAV answers with
  [
    /^(?:the storage for this mount is unavailable|The storage for this mount is unavailable\.)$/,
    "此挂载的存储不可用。",
    "このマウントのストレージを利用できません。",
  ],
  [/^(?:no such mount|No such mount\.)$/, "此挂载不存在。", "このマウントはありません。"],
  [/^this mount is read-only$/, "此挂载为只读。", "このマウントは読み取り専用です。"],
  [/^the top level lists your mounts and is read-only$/, "顶层用于列出挂载，为只读。", "最上位はマウントの一覧で、読み取り専用です。"],
  [/^(?:the source is locked|Locked)$/, "文件已锁定。", "ロックされています。"],
  [/^too many failed sign-ins$/, "登录失败次数过多。", "サインインの失敗が多すぎます。"],
  [/^Not Found$/, "未找到", "見つかりません"],
  [/^Forbidden$/, "没有权限", "権限がありません"],
  [/^Conflict$/, "冲突", "競合しています"],
  [/^Internal Server Error$/, "服务器内部错误", "サーバー内部エラー"],
];

/** A message from the server in the page's language, if it has a translation. */
export function serverText(message: string): string {
  if (lang === "en") return message;
  const hit = known.find(([re]) => re.test(message));
  return hit ? message.replace(hit[0], hit[lang === "zh" ? 1 : 2]) : message;
}
